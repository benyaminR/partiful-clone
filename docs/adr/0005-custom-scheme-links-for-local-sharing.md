# Share links use a custom URL scheme plus a localhost preview page

With no deployment there is no public domain for invite links. Shareable links are custom-scheme deep links (`partiful-clone://e/{id}`, `/c/{id}`, `/u/{id}`, `/album/{id}`, `/card/{id}`, `/cohost/{token}`), and the API serves a minimal HTML preview page at `http://localhost:<port>/e/{id}` that redirects into the app, giving link-preview-card behaviour for local testing. Moving to universal links later means changing the link builder, not the data model.
