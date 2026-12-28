// Browsers can implement only a subset of Media Session actions.
const session = navigator.mediaSession;

export function registerActions(actions) {
    if (!session) return;
    for (const [name, handler] of Object.entries(actions)) {
        try {
            session.setActionHandler(name, handler);
        } catch {
            // An unsupported action should not disable the other controls.
        }
    }
}

export function setPassage(title) {
    if (!session || !window.MediaMetadata) return;
    session.metadata = new MediaMetadata({ title, artist: 'Lofi.Bible' });
}

export function setPlaying(playing) {
    if (session) session.playbackState = playing ? 'playing' : 'paused';
}

export function syncPosition(player) {
    if (!session?.setPositionState) return;
    const { duration, currentTime, playbackRate } = player;
    if (Number.isFinite(duration) && duration > 0 && playbackRate > 0) {
        session.setPositionState({
            duration, playbackRate,
            position: Math.min(duration, Math.max(0, currentTime))
        });
    } else {
        session.setPositionState();
    }
}
