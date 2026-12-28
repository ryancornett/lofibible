import { read, save } from './preferences.js';

export default function Theme(container) {
    const switcher = document.querySelector('.switcher');
    const icon = switcher.querySelector('img');
    switcher.classList.add('theme-switcher');

    function apply(light) {
        container.classList.toggle('light', light);
        icon.src = light ? 'assets/icons/moon.webp' : 'assets/icons/sun.webp';
        switcher.ariaLabel = light ? 'Use dark text theme' : 'Use light text theme';
    }

    apply(read('theme') === 'light');
    switcher.addEventListener('click', () => {
        const light = !container.classList.contains('light');
        apply(light);
        save('theme', light ? 'light' : 'dark');
    });
}
