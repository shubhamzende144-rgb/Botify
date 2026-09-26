export function buildSnippet(publicId: string, widgetUrl = import.meta.env.VITE_WIDGET_URL || "https://YOUR_DOMAIN/widget.js") {
  return `<script src="${widgetUrl}" data-bot-id="${publicId}" async></script>`;
}
