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

