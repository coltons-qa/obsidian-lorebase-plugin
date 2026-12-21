// Background work (request limits, waits between requests) runs on the main
// Obsidian window's clock, so closing a pop-out window can't cancel it.
export function scheduleTimeout(callback: () => void, delay: number): () => void {
    const host = window;
    const handle = host.setTimeout(callback, delay);
    return () => host.clearTimeout(handle);
}

export function scheduleInterval(callback: () => void, delay: number): () => void {
    const host = window;
    const handle = host.setInterval(callback, delay);
    return () => host.clearInterval(handle);
}

/**
 * The window an element is shown in. On-screen work (animation frames,
 * debounces, focus) should use it: a pop-out window runs its own frames, and
 * the main window's can pause while it's hidden.
 */
export function windowOf(el: Node | null | undefined): Window {
    return el?.ownerDocument?.defaultView ?? window;
}
