export default function sleepTimer(pause) {
    const menu = document.querySelector('#sleep');
    const off = menu.options[0];
    let deadline = 0;
    let timeout;

    function reset() {
        clearTimeout(timeout);
        deadline = 0;
        menu.value = 'off';
        off.text = 'Sleep timer';
    }

    function check() {
        if (!deadline || Date.now() < deadline) return false;
        reset();
        pause();
        return true;
    }

    menu.addEventListener('change', () => {
        clearTimeout(timeout);
        deadline = 0;
        off.text = menu.value === 'off' ? 'Sleep timer' : 'Turn timer off';
        if (menu.value === 'off' || menu.value === 'chapter') return;
        const delay = Number(menu.value) * 60000;
        deadline = Date.now() + delay;
        timeout = setTimeout(check, delay);
    });

    // A background tab may have its timeout delayed.
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    return {
        check,
        stopAtEnd() {
            if (menu.value !== 'chapter') return check();
            reset();
            pause();
            return true;
        }
    };
}
