-- StudyAI Database Setup Script
-- Run this ONCE to create the database
-- SQLAlchemy will handle table creation automatically

CREATE DATABASE IF NOT EXISTS studyai
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'studyai_user'@'localhost' IDENTIFIED BY 'your_secure_password';
GRANT ALL PRIVILEGES ON studyai.* TO 'studyai_user'@'localhost';
FLUSH PRIVILEGES;

-- Verify
SHOW DATABASES LIKE 'studyai';
SELECT User, Host FROM mysql.user WHERE User = 'studyai_user';
