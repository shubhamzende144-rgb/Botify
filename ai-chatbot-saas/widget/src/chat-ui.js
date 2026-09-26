export function messageNode(role, text) {
  const node = document.createElement("div");
  node.className = `botify-msg ${role === "user" ? "botify-user" : "botify-bot"}`;
  node.textContent = text;
  return node;
}

export function citationNode(citation) {
  const node = document.createElement("a");
  node.className = "botify-msg botify-bot";
  node.textContent = citation.title || citation.url || "Source";
  if (citation.url) {
    node.href = citation.url;
    node.target = "_blank";
    node.rel = "noreferrer";
  }
  return node;
}
