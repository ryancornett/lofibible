export function read(key) {
    try {
        return JSON.parse(localStorage.getItem('lofi.' + key)) ?? {};
    } catch {
        return {};
    }
}

export function save(key, value) {
    try {
        localStorage.setItem('lofi.' + key, JSON.stringify(value));
    } catch {
        // Listening still works when storage is unavailable.
    }
}
