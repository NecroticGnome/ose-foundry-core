// Hover links on headings with ids.
for (const h of document.querySelectorAll(":is(h1, h2, h3, h4, h5, h6)[id]")) {
  const a = document.createElement("a");
  a.className = "anchor";
  a.href = `#${h.id}`;
  a.textContent = "#";
  a.ariaLabel = "Link to this section";
  h.append(a);
}
