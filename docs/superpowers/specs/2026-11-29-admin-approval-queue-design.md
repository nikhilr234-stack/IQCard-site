# Admin approval queue

Show Profiles awaiting approval above Add a client. Each submitted private profile shows the person's name, username, an administrator-only preview and Approve & make live. The queue uses all clients, independent of directory date/search/status filters. Approval uses the existing administrator action, prevents duplicate clicks, reports failure without removing the profile and refreshes from server data on success. Keep the existing dark workspace and accent palettes.

## Approaches

Keeping approval in the existing directory requires scrolling and can hide submissions behind filters. The user approved a dedicated queue above onboarding instead. Reuse the existing Review status and publication boundary rather than introducing another status or database workflow.

## Constraints

Recovery Preview branch only; no production deployment or database changes. Draft previews and their media require administrator authorization. Existing live profiles do not appear in the queue. Preserve the existing invitation and directory tools.
