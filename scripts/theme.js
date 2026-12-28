export default function Theme(container) {
    const switcher = document.querySelector('.switcher');
    const icon = switcher.querySelector('img');
    switcher.classList.add('theme-switcher');
    switcher.addEventListener('click', () => {
        const light = container.classList.toggle('light');
        icon.src = light ? 'assets/icons/moon.webp' : 'assets/icons/sun.webp';
    });
}
