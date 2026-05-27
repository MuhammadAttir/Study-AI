import io
import json
import logging
import re
import asyncio
from datetime import datetime, timezone, time
from typing import List, Optional
from sqlalchemy.orm import Session

from docx import Document
from docx.shared import Inches, Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH

from reportlab.lib.pagesizes import letter
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle

from app.models.assignment import Assignment
from app.models.models import UploadedFile
from app.ai import router as ai_router

logger = logging.getLogger(__name__)


# ── Strict Outline Sanitizer ───────────────────────────────────────────────

def sanitize_outline_sections(sections: List[str]) -> List[str]:
    """
    Enforces strict academic structure and numbering rules on outline sections:
    1. Ensures there are no duplicated headings (case-insensitive).
    2. Ensures the first section is Introduction.
    3. Ensures the last section is References.
    4. Ensures the second-to-last is Conclusion.
    5. Cleanly numbers the sections sequentially (e.g. 1. Introduction, 2. ..., 3. Conclusion, 4. References).
    """
    sanitized = []
    seen_titles = set()
    
    for s in sections:
        clean = s.strip()
        # Remove leading numbers/dots (e.g., "1. Introduction" -> "Introduction")
        clean = re.sub(r'^\d+(\.\d+)*[\s\.\:-]+', '', clean).strip()
        
        lower_title = clean.lower()
        if not clean or lower_title in seen_titles:
            continue
        
        # Keep body sections clean from duplicates of intro/conclusion/references
        if lower_title in ["introduction", "conclusion", "references", "bibliography"]:
            continue
            
        seen_titles.add(lower_title)
        sanitized.append(clean)
        
    # Reconstruct strict structure:
    # 1. Introduction, 2. Sanitized Body Sections, 3. Conclusion, 4. References
    final_sections = ["Introduction"] + sanitized + ["Conclusion", "References"]
    
    # Number them cleanly and sequentially
    numbered_sections = []
    for idx, title in enumerate(final_sections, 1):
        numbered_sections.append(f"{idx}. {title}")
        
    return numbered_sections


def strip_leading_heading(content_text: str, heading_title: str) -> str:
    """
    Cleans up the AI section content to prevent duplicate headings.
    If any of the first 5 lines start with the heading title (or variations), it strips them.
    """
    # Extract the clean title without numbering/dots (e.g. "1. Introduction" -> "introduction")
    clean_title = re.sub(r'^\d+(\.\d+)*[\s\.\:-]+', '', heading_title).strip().lower()
    
    lines = content_text.split('\n')
    if not lines:
        return content_text.strip()
        
    lines_to_remove = set()
    # Check first 5 lines
    for idx in range(min(5, len(lines))):
        line_stripped = lines[idx].strip()
        if not line_stripped:
            continue
            
        # Clean line of markdown symbols and numbers
        clean_line = re.sub(r'^#+\s*', '', line_stripped).strip()
        clean_line = re.sub(r'^[\*\s_#]+', '', clean_line).strip()
        clean_line = re.sub(r'[\*\s_#]+$', '', clean_line).strip()
        clean_line = re.sub(r'^\d+(\.\d+)*[\s\.\:-]+', '', clean_line).strip().lower()
        
        if clean_line == clean_title or clean_line in ["introduction", "conclusion", "references", "bibliography"]:
            lines_to_remove.add(idx)
            
    new_lines = [line for idx, line in enumerate(lines) if idx not in lines_to_remove]
    
    # Strip leading empty lines
    while new_lines and not new_lines[0].strip():
        new_lines.pop(0)
        
    return "\n".join(new_lines).strip()


def sanitize_assignment_output(content: str) -> str:
    """
    Sanitizes the merged assignment content to:
    1. Ensure no repeated consecutive headings or duplicate section headings exist.
    2. Strip unwanted markdown symbols (like ###, **, or __) from headings and paragraphs.
    3. Ensure clean spacing (exactly one blank line) between sections.
    """
    lines = content.split('\n')
    sanitized_lines = []
    seen_headings = set()
    
    for line in lines:
        line_stripped = line.strip()
        if not line_stripped:
            sanitized_lines.append("")
            continue
            
        # Check if it's a heading
        heading_lvl = detect_heading_level(line_stripped)
        if heading_lvl is not None:
            # Clean heading text
            clean_heading = clean_heading_text(line_stripped)
            clean_heading = re.sub(r'[\*\s_#]+$', '', clean_heading).strip()
            clean_heading = re.sub(r'^[\*\s_#]+', '', clean_heading).strip()
            
            # Normalize heading for duplicate check (remove leading digits and dots)
            norm_heading = re.sub(r'^\d+(\.\d+)*[\s\.\:-]+', '', clean_heading).strip().lower()
            
            if norm_heading in seen_headings:
                logger.info("Removing duplicate heading: %s", line_stripped)
                continue
                
            seen_headings.add(norm_heading)
            
            # Reconstruct clean heading line based on level (keep # for H1, ## for H2, ### for H3)
            # This maintains markdown structure for ReactMarkdown while removing extra formatting symbols.
            if heading_lvl == 1:
                sanitized_lines.append(f"# {clean_heading}")
            elif heading_lvl == 2:
                sanitized_lines.append(f"## {clean_heading}")
            else:
                sanitized_lines.append(f"### {clean_heading}")
        else:
            # Body line: remove bold/italic markers to satisfy "no markdown like ### or **" rule in the body.
            clean_line = re.sub(r'\*\*(.*?)\*\*', r'\1', line)
            clean_line = re.sub(r'__(.*?)__', r'\1', clean_line)
            clean_line = re.sub(r'\*(.*?)\*', r'\1', clean_line)
            clean_line = re.sub(r'_(.*?)_', r'\1', clean_line)
            sanitized_lines.append(clean_line)
            
    # Normalize empty lines (no duplicate blank lines)
    normalized_lines = []
    last_was_empty = False
    for line in sanitized_lines:
        if not line.strip():
            if not last_was_empty:
                normalized_lines.append("")
                last_was_empty = True
        else:
            normalized_lines.append(line)
            last_was_empty = False
            
    return "\n".join(normalized_lines).strip()


# ── Section-Based Generation Engine ──────────────────────────────────────────

async def generate_assignment_content(
    db: Session,
    user_id: int,
    topic: str,
    academic_level: str,
    word_count: int,
    citation_style: str,
    template: str,
    file_ids: Optional[List[int]] = None,
) -> str:
    """
    Concurrently generates outline, intro, body sections, conclusion, and references
    to ensure detailed assignments matching targets without truncation.
    """
    # 1. Fetch grounded context if any
    source_context = ""
    if file_ids:
        files = (
            db.query(UploadedFile)
            .filter(UploadedFile.id.in_(file_ids), UploadedFile.user_id == user_id)
            .all()
        )
        source_context = "\n\n".join(
            f"[{f.original_filename}]\n{f.extracted_text or ''}" for f in files
        )
        if len(source_context) > 6000:
            source_context = source_context[:6000] + "... [truncated source material]"

    # 2. Generate Outline (Flat JSON array of section names)
    outline_prompt = (
        f"Develop a detailed structured outline for an academic assignment on: '{topic}'.\n"
        f"Academic Level: {academic_level}\n"
        f"Citation Style: {citation_style}\n"
        f"Template Style: {template}\n"
        f"Target length: {word_count} words.\n"
        f"Provide ONLY a JSON array of the main section titles. The outline MUST start with '1. Introduction', follow with main body sections (e.g., '2. Literature Review', '3. Discussion'), followed by the conclusion, and finally 'References'.\n"
        f"Example format:\n"
        f'["1. Introduction", "2. Literature Review", "3. Discussion & Critical Analysis", "4. Conclusion", "5. References"]\n'
        f"Return ONLY valid JSON. No surrounding markdown text."
    )

    outline_response = await ai_router.generate(
        task="assignment",
        prompt=outline_prompt,
        temperature=0.5,
    )

    # Strip markdown code blocks if the model wrapped it
    clean_outline = outline_response.strip()
    if clean_outline.startswith("```"):
        clean_outline = clean_outline.split("\n", 1)[-1]
        clean_outline = clean_outline.rsplit("```", 1)[0]
    clean_outline = clean_outline.strip()

    try:
        sections = json.loads(clean_outline)
        if not isinstance(sections, list) or len(sections) < 3:
            raise ValueError("Outline must have at least 3 sections")
    except Exception as exc:
        logger.warning("Failed to parse outline JSON: %s. Using default outline.", exc)
        sections = [
            "1. Introduction",
            "2. Literature Review & Theoretical Framework",
            "3. Discussion & Critical Evaluation",
            "4. Conclusion",
            "5. References"
        ]

    # Enforce strict academic structure and numbering
    sections = sanitize_outline_sections(sections)

    # Calculate word distribution
    # Intro: 15%, Conclusion: 15%, References: 5%, Body sections: Remaining 65% split equally
    intro_target = int(word_count * 0.15)
    conclusion_target = int(word_count * 0.15)
    references_target = int(word_count * 0.05)

    intro_section = sections[0]
    references_section = sections[-1]
    conclusion_section = sections[-2]
    body_sections = sections[1:-2] if len(sections) > 3 else [sections[1]]

    body_target = word_count - intro_target - conclusion_target - references_target
    body_words_per_section = int(body_target / len(body_sections)) if body_sections else body_target

    # 3. Create Parallel Tasks
    # Introduction
    intro_prompt = (
        f"Write the introduction section titled '{intro_section}' for an assignment on: '{topic}'.\n"
        f"Academic Level: {academic_level}\n"
        f"Citation Style: {citation_style}\n"
        f"Template Style: {template}\n"
        f"Section Target Length: {intro_target} words.\n"
        f"This section is part of the following overall outline:\n"
        f"{json.dumps(sections)}\n\n"
        f"Start with a strong academic hook, thesis statement, and map out the overall discussion. Write in a formal academic tone without markdown symbols (e.g. no #, ##, or **)."
    )
    if source_context:
        intro_prompt += f"\nUse this grounded source context for background information:\n{source_context}\n"

    intro_coro = ai_router.generate(
        task="assignment",
        prompt=intro_prompt,
        temperature=0.7,
        max_tokens=1500,
    )

    # Body sections
    body_coros = []
    for idx, body_sec in enumerate(body_sections):
        body_prompt = (
            f"Write the body section titled '{body_sec}' for an assignment on: '{topic}'.\n"
            f"Academic Level: {academic_level}\n"
            f"Citation Style: {citation_style}\n"
            f"Template Style: {template}\n"
            f"Section Target Length: {body_words_per_section} words.\n"
            f"This section is part of the following overall outline:\n"
            f"{json.dumps(sections)}\n\n"
            f"Provide high-quality academic paragraphs, cite sources where appropriate in the {citation_style} style.\n"
            f"Ensure that this section covers its topic deeply, maintains smooth flow, and does not duplicate content from other sections.\n"
            f"Write in a highly formal academic tone without markdown symbols (e.g. no #, ##, or **)."
        )
        if source_context:
            body_prompt += f"\nUse this grounded source context for information:\n{source_context}\n"

        body_coros.append(ai_router.generate(
            task="assignment",
            prompt=body_prompt,
            temperature=0.7,
            max_tokens=1500,
        ))

    # Conclusion
    conclusion_prompt = (
        f"Write the conclusion section titled '{conclusion_section}' for an assignment on: '{topic}'.\n"
        f"Academic Level: {academic_level}\n"
        f"Citation Style: {citation_style}\n"
        f"Template Style: {template}\n"
        f"Section Target Length: {conclusion_target} words.\n"
        f"This section is part of the following overall outline:\n"
        f"{json.dumps(sections)}\n\n"
        f"Summarize the key insights, synthesise the core arguments, and offer a final academic thought.\n"
        f"Write in a highly formal academic tone without markdown symbols (e.g. no #, ##, or **)."
    )
    if source_context:
        conclusion_prompt += f"\nUse this grounded source context if needed:\n{source_context}\n"

    conclusion_coro = ai_router.generate(
        task="assignment",
        prompt=conclusion_prompt,
        temperature=0.7,
        max_tokens=1500,
    )

    # References
    references_prompt = (
        f"Write the references section titled '{references_section}' for an assignment on: '{topic}'.\n"
        f"Academic Level: {academic_level}\n"
        f"Citation Style: {citation_style}\n"
        f"Provide a bibliography of realistic, high-quality, peer-reviewed academic sources formatted perfectly in the {citation_style} style.\n"
        f"Target size: {references_target} words (about 4 to 8 academic citations).\n"
        f"Format as clean text lines without markdown bolding or bullets."
    )

    references_coro = ai_router.generate(
        task="assignment",
        prompt=references_prompt,
        temperature=0.5,
        max_tokens=1000,
    )

    # Gather all AI tasks concurrently!
    results = await asyncio.gather(
        intro_coro,
        *body_coros,
        conclusion_coro,
        references_coro
    )

    intro_text = results[0]
    body_texts = results[1:-2] if len(results) > 3 else [results[1]]
    conclusion_text = results[-2]
    references_text = results[-1]

    generated_content = []
    
    # Sanitize and append each section to completely prevent heading duplicates
    clean_intro = strip_leading_heading(intro_text, intro_section)
    generated_content.append(f"# {intro_section}\n\n{clean_intro}")
    
    for body_sec, body_text in zip(body_sections, body_texts):
        clean_body = strip_leading_heading(body_text, body_sec)
        generated_content.append(f"# {body_sec}\n\n{clean_body}")
        
    clean_conclusion = strip_leading_heading(conclusion_text, conclusion_section)
    generated_content.append(f"# {conclusion_section}\n\n{clean_conclusion}")
    
    clean_references = strip_leading_heading(references_text, references_section)
    generated_content.append(f"# {references_section}\n\n{clean_references}")

    # Merge and run final formatting cleanup
    merged_document = "\n\n".join(generated_content)
    return sanitize_assignment_output(merged_document)


# ── Heading Level Detectors & LaTeX Helpers ─────────────────────────────────

def detect_heading_level(line: str) -> Optional[int]:
    """
    Detects if a line is a heading and returns its level (1, 2, or 3), or None.
    Supports both markdown headings ('#', '##', '###') and clean numbered headings (e.g. '1. Introduction', '2.1 Sub-topic').
    """
    line_stripped = line.strip()
    if not line_stripped:
        return None
        
    # Check markdown headings
    if line_stripped.startswith('###'):
        return 3
    elif line_stripped.startswith('##'):
        return 2
    elif line_stripped.startswith('#'):
        return 1
        
    # Check clean numbered headings
    # Level 3: e.g. "2.1.1. Deep Analysis" or "2.1.1 Deep Analysis"
    if re.match(r'^\d+\.\d+\.\d+\.?\s+[A-Za-z]', line_stripped):
        return 3
    # Level 2: e.g. "2.1. Theoretical Framework" or "2.1 Theoretical Framework"
    elif re.match(r'^\d+\.\d+\.?\s+[A-Za-z]', line_stripped):
        return 2
    # Level 1: e.g. "1. Introduction" or "5. References"
    elif re.match(r'^\d+\.?\s+[A-Za-z]', line_stripped):
        return 1
        
    return None


def clean_heading_text(line: str) -> str:
    """Removes leading markdown characters from a heading line."""
    line_stripped = line.strip()
    # Remove markdown #
    line_stripped = re.sub(r'^#+\s*', '', line_stripped)
    return line_stripped


def escape_latex(text: str) -> str:
    """Escapes characters that have special meaning in LaTeX."""
    replacements = [
        ('\\', '\\textbackslash{}'),
        ('&', '\\&'),
        ('%', '\\%'),
        ('$', '\\$'),
        ('#', '\\#'),
        ('_', '\\_'),
        ('{', '\\{'),
        ('}', '\\}'),
        ('~', '\\textasciitilde{}'),
        ('^', '\\textasciicircum{}'),
    ]
    for old, new in replacements:
        if old == '\\':
            text = text.replace(old, new)
        else:
            text = text.replace(old, new)
    return text


def parse_markdown_formatting_to_latex(text: str) -> str:
    """Converts common markdown formatting (*italic*, **bold**) to LaTeX equivalents."""
    text = re.sub(r'\*\*(.*?)\*\*', r'\\textbf{\1}', text)
    text = re.sub(r'__(.*?)__', r'\\textbf{\1}', text)
    text = re.sub(r'\*(.*?)\*', r'\\textit{\1}', text)
    text = re.sub(r'_(.*?)_', r'\\textit{\1}', text)
    return text


# ── Document Exporter: DOCX ──────────────────────────────────────────────────

def export_to_docx(assignment: Assignment) -> io.BytesIO:
    """Generate and style a justified, professional .docx file from an Assignment model."""
    doc = Document()

    # Configure academic standard Margins (standard 1 inch)
    for section in doc.sections:
        section.top_margin = Inches(1)
        section.bottom_margin = Inches(1)
        section.left_margin = Inches(1)
        section.right_margin = Inches(1)

    # 1. Cover Page / Title Page
    title_p = doc.add_paragraph()
    title_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title_p.paragraph_format.space_before = Pt(72)  # push title down
    title_run = title_p.add_run(assignment.topic.upper() + "\n\n\n\n")
    title_run.bold = True
    title_run.font.size = Pt(22)
    title_run.font.name = 'Times New Roman'

    meta_p = doc.add_paragraph()
    meta_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    meta_p.paragraph_format.space_after = Pt(24)

    student_details = (
        f"Submitted by:\n"
        f"Name: {assignment.student_name or 'N/A'}\n"
        f"Roll Number: {assignment.roll_number or 'N/A'}\n"
        f"Department: {assignment.department or 'N/A'}\n\n"
        f"Submitted to:\n"
        f"Instructor Name: {assignment.instructor_name or 'N/A'}\n"
        f"Course: {assignment.course_name or 'N/A'}\n"
        f"Institution: {assignment.institution_name or 'N/A'}\n\n"
        f"Submission Date: {assignment.submission_date or 'N/A'}\n"
    )
    meta_run = meta_p.add_run(student_details)
    meta_run.font.size = Pt(12)
    meta_run.font.name = 'Times New Roman'

    doc.add_page_break()

    # 2. Main Content
    lines = assignment.content.split('\n')
    for line in lines:
        line_stripped = line.strip()
        if not line_stripped:
            continue

        heading_lvl = detect_heading_level(line_stripped)
        if heading_lvl is not None:
            clean_text = clean_heading_text(line_stripped)
            h = doc.add_heading(clean_text, level=heading_lvl)
            if heading_lvl == 1:
                h.paragraph_format.space_before = Pt(22)
                h.paragraph_format.space_after = Pt(10)
                font_sz = Pt(16)
                is_bold = True
                is_italic = False
            elif heading_lvl == 2:
                h.paragraph_format.space_before = Pt(16)
                h.paragraph_format.space_after = Pt(8)
                font_sz = Pt(14)
                is_bold = True
                is_italic = False
            else:
                h.paragraph_format.space_before = Pt(12)
                h.paragraph_format.space_after = Pt(6)
                font_sz = Pt(12)
                is_bold = True
                is_italic = True
                
            for run in h.runs:
                run.font.name = 'Times New Roman'
                run.font.size = font_sz
                run.bold = is_bold
                run.italic = is_italic
        elif line_stripped.startswith('- ') or line_stripped.startswith('* '):
            p = doc.add_paragraph(line_stripped[2:].strip(), style='List Bullet')
            p.paragraph_format.space_after = Pt(6)
            for run in p.runs:
                run.font.name = 'Times New Roman'
                run.font.size = Pt(12)
        else:
            p = doc.add_paragraph(line)
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            p.paragraph_format.line_spacing = 1.15
            p.paragraph_format.space_after = Pt(12)
            for run in p.runs:
                run.font.name = 'Times New Roman'
                run.font.size = Pt(12)

    file_stream = io.BytesIO()
    doc.save(file_stream)
    file_stream.seek(0)
    return file_stream


# ── Document Exporter: PDF ───────────────────────────────────────────────────

def export_to_pdf(assignment: Assignment) -> io.BytesIO:
    """Generate and style a justified, professional .pdf file from an Assignment model."""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        rightMargin=72,
        leftMargin=72,
        topMargin=72,
        bottomMargin=72,
    )

    styles = getSampleStyleSheet()

    # Define custom elements styles
    title_style = ParagraphStyle(
        'DocTitle',
        parent=styles['Normal'],
        fontName='Times-Bold',
        fontSize=22,
        leading=26,
        alignment=1,  # Center
        spaceAfter=30,
    )

    meta_style = ParagraphStyle(
        'DocMeta',
        parent=styles['Normal'],
        fontName='Times-Roman',
        fontSize=12,
        leading=18,
        alignment=1,  # Center
        spaceAfter=15,
    )

    h1_style = ParagraphStyle(
        'DocH1',
        parent=styles['Heading1'],
        fontName='Times-Bold',
        fontSize=16,
        leading=20,
        spaceBefore=22,
        spaceAfter=10,
        keepWithNext=True,
        alignment=0,  # Left-aligned
    )

    h2_style = ParagraphStyle(
        'DocH2',
        parent=styles['Heading2'],
        fontName='Times-Bold',
        fontSize=14,
        leading=18,
        spaceBefore=16,
        spaceAfter=8,
        keepWithNext=True,
        alignment=0,
    )

    h3_style = ParagraphStyle(
        'DocH3',
        parent=styles['Heading3'],
        fontName='Times-BoldItalic',
        fontSize=12,
        leading=16,
        spaceBefore=12,
        spaceAfter=6,
        keepWithNext=True,
        alignment=0,
    )

    body_style = ParagraphStyle(
        'DocBody',
        parent=styles['BodyText'],
        fontName='Times-Roman',
        fontSize=12,
        leading=18,
        spaceAfter=12,
        alignment=4,  # Justified text (TA_JUSTIFY = 4)
    )

    list_style = ParagraphStyle(
        'DocList',
        parent=styles['BodyText'],
        fontName='Times-Roman',
        fontSize=12,
        leading=18,
        spaceAfter=6,
        leftIndent=20,
        alignment=0,  # Left aligned for bulleted lists
    )

    story = []

    # 1. Cover Page
    story.append(Spacer(1, 80))
    story.append(Paragraph(assignment.topic.upper(), title_style))
    story.append(Spacer(1, 40))

    details_html = (
        f"<b>SUBMITTED BY:</b><br/>"
        f"Name: {assignment.student_name or 'N/A'}<br/>"
        f"Roll Number: {assignment.roll_number or 'N/A'}<br/>"
        f"Department: {assignment.department or 'N/A'}<br/><br/><br/>"
        f"<b>SUBMITTED TO:</b><br/>"
        f"Instructor Name: {assignment.instructor_name or 'N/A'}<br/>"
        f"Course: {assignment.course_name or 'N/A'}<br/>"
        f"Institution: {assignment.institution_name or 'N/A'}<br/><br/><br/>"
        f"<b>Submission Date:</b> {assignment.submission_date or 'N/A'}"
    )
    story.append(Paragraph(details_html, meta_style))
    story.append(PageBreak())

    # 2. Content
    lines = assignment.content.split('\n')
    for line in lines:
        line_stripped = line.strip()
        if not line_stripped:
            continue

        heading_lvl = detect_heading_level(line_stripped)
        if heading_lvl is not None:
            clean_text = clean_heading_text(line_stripped)
            if heading_lvl == 1:
                story.append(Paragraph(clean_text, h1_style))
            elif heading_lvl == 2:
                story.append(Paragraph(clean_text, h2_style))
            else:
                story.append(Paragraph(clean_text, h3_style))
        elif line_stripped.startswith('- ') or line_stripped.startswith('* '):
            text = line_stripped[2:].strip()
            story.append(Paragraph(f"&bull; {text}", list_style))
        else:
            story.append(Paragraph(line, body_style))

    doc.build(story)
    buffer.seek(0)
    return buffer


# ── Document Exporter: LaTeX (TEX) ──────────────────────────────────────────

def export_to_tex(assignment: Assignment) -> io.BytesIO:
    """Generate a high-quality, compiles-cleanly .tex file from an Assignment model."""
    topic = escape_latex(assignment.topic)
    student_name = escape_latex(assignment.student_name or 'N/A')
    roll_number = escape_latex(assignment.roll_number or 'N/A')
    department = escape_latex(assignment.department or 'N/A')
    instructor_name = escape_latex(assignment.instructor_name or 'N/A')
    course_name = escape_latex(assignment.course_name or 'N/A')
    institution_name = escape_latex(assignment.institution_name or 'N/A')
    submission_date = escape_latex(assignment.submission_date or 'N/A')

    tex_content = []
    
    # Header & Packages
    tex_content.append(r"\documentclass[12pt, letterpaper]{article}")
    tex_content.append(r"\usepackage[utf8]{inputenc}")
    tex_content.append(r"\usepackage[margin=1in]{geometry}")
    tex_content.append(r"\usepackage{titlesec}")
    tex_content.append(r"\usepackage{setspace}")
    tex_content.append(r"\usepackage{enumitem}")
    tex_content.append(r"\usepackage{hyperref}")
    tex_content.append("")
    tex_content.append(r"\doublespacing")
    tex_content.append("")
    tex_content.append(r"\begin{document}")
    tex_content.append("")
    
    # Cover Page
    tex_content.append(r"\begin{titlepage}")
    tex_content.append(r"    \centering")
    tex_content.append(r"    \vspace*{2cm}")
    tex_content.append(f"    {{\\huge \\bfseries {topic.upper()} \\par}}")
    tex_content.append(r"    \vspace{2.5cm}")
    tex_content.append(r"    {{\large \textbf{Submitted by:} \par}}")
    tex_content.append(r"    \vspace{0.2cm}")
    tex_content.append(f"    {{\\large Name: {student_name} \\par}}")
    tex_content.append(f"    {{\\large Roll Number: {roll_number} \\par}}")
    tex_content.append(f"    {{\\large Department: {department} \\par}}")
    tex_content.append(r"    \vspace{2cm}")
    tex_content.append(r"    {{\large \textbf{Submitted to:} \par}}")
    tex_content.append(r"    \vspace{0.2cm}")
    tex_content.append(f"    {{\\large Instructor: {instructor_name} \\par}}")
    tex_content.append(f"    {{\\large Course: {course_name} \\par}}")
    tex_content.append(f"    {{\\large Institution: {institution_name} \\par}}")
    tex_content.append(r"    \vspace{2.5cm}")
    tex_content.append(f"    {{\\large Submission Date: {submission_date} \\par}}")
    tex_content.append(r"    \vfill")
    tex_content.append(r"\end{titlepage}")
    tex_content.append("")
    tex_content.append(r"\newpage")
    tex_content.append("")
    
    # Content body
    in_list = False
    lines = assignment.content.split('\n')
    for line in lines:
        line_stripped = line.strip()
        if not line_stripped:
            if in_list:
                tex_content.append(r"\end{itemize}")
                in_list = False
            tex_content.append("")
            continue
            
        heading_lvl = detect_heading_level(line_stripped)
        if heading_lvl is not None:
            if in_list:
                tex_content.append(r"\end{itemize}")
                in_list = False
            heading_text = escape_latex(clean_heading_text(line_stripped))
            if heading_lvl == 1:
                tex_content.append(f"\\section*{{{heading_text}}}")
            elif heading_lvl == 2:
                tex_content.append(f"\\subsection*{{{heading_text}}}")
            else:
                tex_content.append(f"\\subsubsection*{{{heading_text}}}")
        elif line_stripped.startswith('- ') or line_stripped.startswith('* '):
            if not in_list:
                tex_content.append(r"\begin{itemize}")
                in_list = True
            item_text = escape_latex(line_stripped[2:].strip())
            tex_content.append(f"  \\item {item_text}")
        else:
            if in_list:
                tex_content.append(r"\end{itemize}")
                in_list = False
            para_text = escape_latex(line_stripped)
            para_text = parse_markdown_formatting_to_latex(para_text)
            tex_content.append(para_text)
            
    if in_list:
        tex_content.append(r"\end{itemize}")
        
    tex_content.append("")
    tex_content.append(r"\end{document}")
    
    buffer = io.BytesIO("\n".join(tex_content).encode('utf-8'))
    buffer.seek(0)
    return buffer
