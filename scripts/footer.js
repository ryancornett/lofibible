export default function Footer() {
    const app = document.querySelector('.app');
    const dialog = document.getElementById('info-modal');
    const opener = document.getElementById('info-clickable');
    const close = document.getElementById('close-info');

    opener.addEventListener('click', () => {
        dialog.showModal();
        close.focus();
        app.classList.add('dialog-opened');
    });
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
        if (event.target !== dialog) return;
        const { left, right, top, bottom } = dialog.getBoundingClientRect();
        const { clientX: x, clientY: y } = event;
        if (x < left || x > right || y < top || y > bottom) dialog.close();
    });
    dialog.addEventListener('close', () => {
        app.classList.remove('dialog-opened');
        opener.focus();
    });
}
