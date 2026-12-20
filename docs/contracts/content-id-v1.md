# Content identity contract v1

Status: accepted for the content-ID syntax and validator only; the rest of W0 remains draft. Source: design v1.3 sections 5.3 and 14. IDs are stable, case-sensitive lowercase ASCII strings consisting of at least two dot-separated segments. Each segment starts with a letter and continues with letters, digits or underscores. Maximum length is 128 bytes. A content ID identifies configured content; it is not an entity ID, filename, localized name, authorization grant or executable code. Renaming an existing ID requires an explicit migration/alias policy that is not yet decided.

The validator returns a boolean and does not silently normalize input. Registry-level uniqueness, required type prefixes, asset references, schemas, version compatibility and semantic validation are separate requirements and are not satisfied by syntax alone. Numeric map aliases in the design are not content IDs.
