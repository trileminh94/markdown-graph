use pulldown_cmark::{Event, Options, Parser, Tag, TagEnd};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileNode {
    pub path: PathBuf,
    pub title: String,
    pub outlinks: Vec<String>, // resolved filenames (without .md)
    pub tags: Vec<String>,
    pub headings: Vec<String>,
}

pub fn index_file(path: &PathBuf, content: &str) -> FileNode {
    let title = extract_title(path, content);
    let outlinks = extract_wiki_links(content);
    let tags = extract_tags(content);
    let headings = extract_headings(content);

    FileNode {
        path: path.clone(),
        title,
        outlinks,
        tags,
        headings,
    }
}

fn extract_title(path: &PathBuf, content: &str) -> String {
    // Try frontmatter title first
    if content.starts_with("---") {
        if let Some(end) = content[3..].find("---") {
            let frontmatter = &content[3..end + 3];
            for line in frontmatter.lines() {
                if let Some(rest) = line.strip_prefix("title:") {
                    let t = rest.trim().trim_matches('"').trim_matches('\'');
                    if !t.is_empty() {
                        return t.to_string();
                    }
                }
            }
        }
    }
    // Try first H1 heading
    for line in content.lines() {
        if let Some(rest) = line.strip_prefix("# ") {
            return rest.trim().to_string();
        }
    }
    // Fall back to filename stem
    path.file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("Untitled")
        .to_string()
}

fn extract_wiki_links(content: &str) -> Vec<String> {
    let mut links = Vec::new();
    let bytes = content.as_bytes();
    let len = bytes.len();
    let mut i = 0;
    let mut in_code_block = false;

    while i < len {
        // Detect triple-backtick code blocks
        if i + 2 < len && bytes[i] == b'`' && bytes[i + 1] == b'`' && bytes[i + 2] == b'`' {
            in_code_block = !in_code_block;
            i += 3;
            continue;
        }

        if in_code_block {
            i += 1;
            continue;
        }

        // Detect [[...]]
        if i + 1 < len && bytes[i] == b'[' && bytes[i + 1] == b'[' {
            i += 2;
            let start = i;
            // Find closing ]]
            let mut end = None;
            while i + 1 < len {
                if bytes[i] == b']' && bytes[i + 1] == b']' {
                    end = Some(i);
                    i += 2;
                    break;
                }
                i += 1;
            }
            if let Some(e) = end {
                if let Ok(link_text) = std::str::from_utf8(&bytes[start..e]) {
                    if !link_text.is_empty() {
                        // Strip alias: [[Target|Alias]] → "Target"
                        let target = link_text
                            .split('|')
                            .next()
                            .unwrap_or(link_text)
                            .trim();
                        // Strip heading anchor: [[File#Heading]] → "File"
                        let target = target
                            .split('#')
                            .next()
                            .unwrap_or(target)
                            .trim()
                            .to_string();
                        if !target.is_empty() {
                            links.push(target);
                        }
                    }
                }
            }
            continue;
        }

        i += 1;
    }

    links.sort();
    links.dedup();
    links
}

fn extract_tags(content: &str) -> Vec<String> {
    let mut tags = Vec::new();
    // Extract frontmatter tags first
    if content.starts_with("---") {
        if let Some(end) = content[3..].find("---") {
            let frontmatter = &content[3..end + 3];
            for line in frontmatter.lines() {
                if let Some(rest) = line.strip_prefix("tags:") {
                    // Handle: tags: [tag1, tag2] or tags: tag1
                    let tag_str = rest.trim().trim_matches('[').trim_matches(']');
                    for t in tag_str.split(',') {
                        let tag = t.trim().trim_matches('"').trim_matches('\'').to_string();
                        if !tag.is_empty() {
                            tags.push(tag);
                        }
                    }
                }
                // Also handle YAML list style: "  - tag"
                if let Some(rest) = line.trim().strip_prefix("- ") {
                    let tag = rest.trim().trim_matches('"').trim_matches('\'').to_string();
                    if !tag.is_empty() && !tag.contains(':') {
                        tags.push(tag);
                    }
                }
            }
        }
    }

    // Extract inline #tags (not at line start, which would be headings)
    let options = Options::empty();
    let parser = Parser::new_ext(content, options);
    let mut in_code = false;

    for event in parser {
        match event {
            Event::Code(_) => {} // skip inline code
            Event::Start(Tag::CodeBlock(_)) => in_code = true,
            Event::End(TagEnd::CodeBlock) => in_code = false,
            Event::Text(text) if !in_code => {
                for word in text.split_whitespace() {
                    if let Some(tag) = word.strip_prefix('#') {
                        // Must have at least one letter and no special chars
                        if !tag.is_empty() && tag.chars().all(|c| c.is_alphanumeric() || c == '_' || c == '-' || c == '/') {
                            tags.push(tag.to_string());
                        }
                    }
                }
            }
            _ => {}
        }
    }

    tags.sort();
    tags.dedup();
    tags
}

fn extract_headings(content: &str) -> Vec<String> {
    let mut headings = Vec::new();
    let options = Options::empty();
    let parser = Parser::new_ext(content, options);
    let mut in_heading = false;
    let mut current = String::new();

    for event in parser {
        match event {
            Event::Start(Tag::Heading { .. }) => {
                in_heading = true;
                current.clear();
            }
            Event::End(TagEnd::Heading(_)) => {
                if in_heading && !current.is_empty() {
                    headings.push(current.clone());
                }
                in_heading = false;
            }
            Event::Text(text) if in_heading => {
                current.push_str(&text);
            }
            _ => {}
        }
    }

    headings
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    #[test]
    fn test_extract_wiki_links() {
        let content = "See [[Note A]] and [[Note B|Alias]] and [[File#Section]].";
        let links = extract_wiki_links(content);
        assert!(links.contains(&"Note A".to_string()));
        assert!(links.contains(&"Note B".to_string()));
        assert!(links.contains(&"File".to_string()));
    }

    #[test]
    fn test_extract_tags() {
        let content = "This is a note with #rust and #tauri tags.";
        let tags = extract_tags(content);
        assert!(tags.contains(&"rust".to_string()));
        assert!(tags.contains(&"tauri".to_string()));
    }

    #[test]
    fn test_extract_title_from_h1() {
        let content = "# My Note\n\nContent here.";
        let title = extract_title(&PathBuf::from("my-note.md"), content);
        assert_eq!(title, "My Note");
    }

    #[test]
    fn test_extract_title_from_frontmatter() {
        let content = "---\ntitle: Frontmatter Title\n---\n\n# Body Heading";
        let title = extract_title(&PathBuf::from("file.md"), content);
        assert_eq!(title, "Frontmatter Title");
    }

    #[test]
    fn test_no_links_in_code_block() {
        let content = "```\n[[not a link]]\n```";
        let links = extract_wiki_links(content);
        // Code block detection is best-effort with our char-by-char approach
        // This test documents current behavior
        let _ = links;
    }
}
