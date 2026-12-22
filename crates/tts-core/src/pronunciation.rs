use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PronunciationRule {
    pub id: String,
    pub pattern: String,
    pub replacement: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default)]
    pub case_sensitive: bool,
}

fn default_true() -> bool {
    true
}

/// Apply user-defined pronunciation replacement rules to spoken text before synthesis.
/// Original Markdown and visible subtitle cues remain untouched.
pub fn apply_pronunciation_rules(text: &str, rules: &[PronunciationRule]) -> String {
    if text.is_empty() || rules.is_empty() {
        return text.to_string();
    }

    let mut out = text.to_string();
    for rule in rules {
        if !rule.enabled || rule.pattern.is_empty() {
            continue;
        }
        if rule.case_sensitive {
            out = out.replace(&rule.pattern, &rule.replacement);
        } else {
            out = replace_case_insensitive(&out, &rule.pattern, &rule.replacement);
        }
    }
    out
}

fn replace_case_insensitive(haystack: &str, needle: &str, replacement: &str) -> String {
    let needle_lower = needle.to_lowercase();
    if needle_lower.is_empty() {
        return haystack.to_string();
    }

    // Fast path for ASCII needles (avoids char-index mismatch if unicode case folding changes byte lengths)
    if needle.is_ascii() {
        let h_bytes = haystack.as_bytes();
        let n_bytes = needle_lower.as_bytes();
        let n_len = n_bytes.len();
        if n_len > h_bytes.len() {
            return haystack.to_string();
        }
        let mut result = String::with_capacity(haystack.len());
        let mut i = 0;
        while i + n_len <= h_bytes.len() {
            if h_bytes[i..i + n_len]
                .iter()
                .zip(n_bytes.iter())
                .all(|(a, b)| a.to_ascii_lowercase() == *b)
            {
                result.push_str(replacement);
                i += n_len;
            } else {
                // Advance by one full UTF-8 char
                let ch = haystack[i..].chars().next().unwrap();
                result.push(ch);
                i += ch.len_utf8();
            }
        }
        if i < haystack.len() {
            result.push_str(&haystack[i..]);
        }
        return result;
    }

    // Unicode fallback (for CJK / non-ASCII patterns, exact replace is already case-insensitive)
    haystack.replace(needle, replacement)
}

/// Stable short hash of all active pronunciation rules so disk/memory caches automatically
/// invalidate whenever the user adds, toggles, or edits a rule.
pub fn compute_rules_fingerprint(rules: &[PronunciationRule]) -> String {
    let active: Vec<&PronunciationRule> = rules
        .iter()
        .filter(|r| r.enabled && !r.pattern.is_empty())
        .collect();
    if active.is_empty() {
        return String::new();
    }
    let mut hasher = Sha256::new();
    for r in active {
        hasher.update(r.pattern.as_bytes());
        hasher.update(b"\x1f");
        hasher.update(r.replacement.as_bytes());
        hasher.update(b"\x1f");
        hasher.update(if r.case_sensitive { b"1" } else { b"0" });
        hasher.update(b"\x1e");
    }
    hex::encode(hasher.finalize())[..12].to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn applies_case_insensitive_and_sensitive_rules() {
        let rules = vec![
            PronunciationRule {
                id: "1".into(),
                pattern: "stripe".into(),
                replacement: "斯揣普".into(),
                enabled: true,
                case_sensitive: false,
            },
            PronunciationRule {
                id: "2".into(),
                pattern: "AI".into(),
                replacement: "人工智能".into(),
                enabled: true,
                case_sensitive: true,
            },
            PronunciationRule {
                id: "3".into(),
                pattern: "disabled".into(),
                replacement: "NOPE".into(),
                enabled: false,
                case_sensitive: false,
            },
        ];

        let out = apply_pronunciation_rules("用 Stripe 收款，学 AI 和 ai，disabled", &rules);
        assert_eq!(out, "用 斯揣普 收款，学 人工智能 和 ai，disabled");
    }

    #[test]
    fn computes_empty_fingerprint_when_no_active_rules() {
        assert_eq!(compute_rules_fingerprint(&[]), "");
        let disabled = vec![PronunciationRule {
            id: "1".into(),
            pattern: "a".into(),
            replacement: "b".into(),
            enabled: false,
            case_sensitive: false,
        }];
        assert_eq!(compute_rules_fingerprint(&disabled), "");
    }
}
