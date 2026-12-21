/**
 * Adds an editor's layout, written as an HTML template, to `parent`. The nodes
 * are created in the parent's own document, so an editor opened in a pop-out
 * window gets nodes that belong to that window.
 */
export function appendEditorTemplate(parent: HTMLElement, template: string): void {
    const parsed = new DOMParser().parseFromString(template, 'text/html');
    const doc = parent.ownerDocument;
    const fragment = doc.createDocumentFragment();
    for (const child of Array.from(parsed.body.childNodes)) {
        fragment.appendChild(doc.importNode(child, true));
    }
    parent.appendChild(fragment);
}
