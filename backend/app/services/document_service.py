"""
Document Processing Service: Extraction + Chunking
"""
import os
import re
from typing import List, Tuple
from app.core.config import settings


def extract_text_from_file(filepath: str, file_type: str) -> str:
    """Extract text from various file formats."""
    try:
        if file_type == "pdf":
            return _extract_pdf(filepath)
        elif file_type == "docx":
            return _extract_docx(filepath)
        elif file_type == "pptx":
            return _extract_pptx(filepath)
        elif file_type in ["txt", "md"]:
            return _extract_text(filepath)
        elif file_type in ["py", "js", "ts", "java", "cpp", "c", "cs", "go", "rs"]:
            return _extract_text(filepath)
        else:
            return ""
    except Exception as e:
        print(f"Error extracting text from {filepath}: {e}")
        return ""


def _extract_pdf(filepath: str) -> str:
    try:
        import fitz  # PyMuPDF
        doc = fitz.open(filepath)
        text_parts = []
        for page_num, page in enumerate(doc):
            text = page.get_text("text")
            if text.strip():
                text_parts.append(f"[Page {page_num + 1}]\n{text}")
        doc.close()
        return "\n\n".join(text_parts)
    except ImportError:
        return "PyMuPDF not installed. Cannot extract PDF text."
    except Exception as e:
        return f"Error reading PDF: {str(e)}"


def _extract_docx(filepath: str) -> str:
    try:
        from docx import Document
        doc = Document(filepath)
        paragraphs = []
        for para in doc.paragraphs:
            if para.text.strip():
                prefix = ""
                if para.style.name.startswith("Heading"):
                    level = para.style.name.split()[-1]
                    prefix = "#" * int(level) + " " if level.isdigit() else "## "
                paragraphs.append(f"{prefix}{para.text}")
        return "\n\n".join(paragraphs)
    except ImportError:
        return "python-docx not installed."
    except Exception as e:
        return f"Error reading DOCX: {str(e)}"


def _extract_pptx(filepath: str) -> str:
    try:
        from pptx import Presentation
        prs = Presentation(filepath)
        slides_text = []
        for i, slide in enumerate(prs.slides):
            slide_parts = [f"[Slide {i + 1}]"]
            for shape in slide.shapes:
                if hasattr(shape, "text") and shape.text.strip():
                    slide_parts.append(shape.text.strip())
            if len(slide_parts) > 1:
                slides_text.append("\n".join(slide_parts))
        return "\n\n".join(slides_text)
    except ImportError:
        return "python-pptx not installed."
    except Exception as e:
        return f"Error reading PPTX: {str(e)}"


def _extract_text(filepath: str) -> str:
    try:
        with open(filepath, "r", encoding="utf-8", errors="replace") as f:
            return f.read()
    except Exception as e:
        return f"Error reading file: {str(e)}"


def chunk_text(text: str, chunk_size: int = None, overlap: int = None) -> List[str]:
    """Split text into overlapping chunks, sentence-aware."""
    chunk_size = chunk_size or settings.CHUNK_SIZE
    overlap = overlap or settings.CHUNK_OVERLAP

    if not text or not text.strip():
        return []

    # Split into sentences
    sentences = re.split(r'(?<=[.!?])\s+', text)
    chunks = []
    current_chunk = ""

    for sentence in sentences:
        if len(current_chunk) + len(sentence) <= chunk_size:
            current_chunk += (" " if current_chunk else "") + sentence
        else:
            if current_chunk:
                chunks.append(current_chunk.strip())
            # Start new chunk with overlap
            if overlap > 0 and chunks:
                # Take last `overlap` chars of previous chunk as context
                overlap_text = current_chunk[-overlap:] if len(current_chunk) > overlap else current_chunk
                current_chunk = overlap_text + " " + sentence
            else:
                current_chunk = sentence

    if current_chunk.strip():
        chunks.append(current_chunk.strip())

    return chunks


def search_chunks(chunks_with_text: List[Tuple[int, str]], query: str, top_k: int = 5) -> List[str]:
    """Simple keyword-based relevance search across chunks."""
    query_words = set(query.lower().split())
    scored = []

    for _, chunk_text_val in chunks_with_text:
        chunk_words = set(chunk_text_val.lower().split())
        overlap = len(query_words & chunk_words)
        scored.append((overlap, chunk_text_val))

    scored.sort(key=lambda x: x[0], reverse=True)
    return [text for _, text in scored[:top_k] if _ > 0] or [text for _, text in scored[:3]]
