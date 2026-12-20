(() => {
    const root = document.documentElement;
    const themes = {
        original: ["Рассвет", "Исходное оформление", "#ebcaa8", "#fff0c7", "#d49b6a", "#533124"],
        universal: ["Универсальная", "Снежные вершины", "#F8FAFC", "#2563EB", "#E2E8F0", "#0F172A"],
        premium: ["Премиум", "Золотой город", "#F5F1E8", "#C9A227", "#7A6A4F", "#111111"],
        eco: ["Эко", "Лесная долина", "#F7F4EA", "#D8A25D", "#74A57F", "#1B4332"],
        night: ["Креатив", "Луна и звёзды", "#0B0B0F", "#F4F4F5", "#7C3AED", "#A3E635"]
    };
    const key = "iivanychTheme";
    function apply(id) {
        if (!Object.hasOwn(themes, id)) id = "original";
        if (id === "original") delete root.dataset.theme;
        else root.dataset.theme = id;
    }
    try { apply(localStorage.getItem(key)); } catch {}
    window.addEventListener("storage", event => {
        if (event.key === key) apply(event.newValue);
    });

    document.addEventListener("DOMContentLoaded", () => {
        const panel = document.getElementById("themes");
        const list = panel.querySelector(".theme-list");
        for (const [id, [name, description, sky, sun, ridge, ink]] of Object.entries(themes)) {
            const button = document.createElement("button");
            button.type = "button";
            button.dataset.choice = id;
            button.innerHTML = `
                <svg viewBox="0 0 96 62" width="96" height="62" aria-hidden="true">
                    <rect width="96" height="62" fill="${sky}"/>
                    <circle cx="69" cy="19" r="11" fill="${sun}"/>
                    <path fill="${ridge}" d="M0 39L25 16L45 37L62 28L96 42V62H0Z"/>
                    <path fill="${id === "night" ? "#24223a" : ink}" d="M0 34L43 52L96 31V62H0Z"/>
                    <use href="#sample-${id}" fill="${ink}"/>
                </svg>
                <span>${name}<small>${description}</small></span>`;
            button.onclick = () => {
                apply(id);
                try { localStorage.setItem(key, id); } catch {}
                panel.close();
            };
            list.append(button);
        }
        for (const trigger of document.querySelectorAll("[data-open-themes]")) {
            trigger.onclick = () => {
                closeCatalog();
                const current = root.dataset.theme || "original";
                for (const button of list.children) {
                    button.setAttribute("aria-pressed", String(current === button.dataset.choice));
                }
                panel.showModal();
                list.querySelector('[aria-pressed="true"]').focus();
            };
        }
        panel.onclick = event => {
            if (event.target === panel && event.clientX < panel.getBoundingClientRect().left) panel.close();
        };

        // Irregular star positions stay stable between visits.
        let seed = 1559;
        const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
        for (const layer of document.querySelectorAll(".star-field")) {
            for (let i = 0; i < 54; i++) {
                const star = document.createElementNS("http://www.w3.org/2000/svg", "circle");
                star.setAttribute("cx", random() * 100 + "%");
                star.setAttribute("cy", random() * 100 + "%");
                star.setAttribute("r", 0.55 + random() * 1.15);
                star.setAttribute("opacity", .32 + random() * .68);
                layer.append(star);
            }
        }
    });
})();

(() => {
    const root = document.documentElement;
    const key = "iivanychSceneMotion";
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let preference;
    try { preference = localStorage.getItem(key); } catch {}

    function syncMotion() {
        const paused = preference === "off" || (preference !== "on" && reduced.matches);
        root.classList.toggle("scene-paused", paused);
        const button = document.getElementById("scenePause");
        if (!button) return;
        button.setAttribute("aria-pressed", String(paused));
        button.title = paused ? "Включить анимацию" : "Приостановить анимацию";
        button.setAttribute("aria-label", button.title);
    }
    syncMotion();
    reduced.addEventListener("change", syncMotion);
    document.addEventListener("DOMContentLoaded", () => {
        syncMotion();
        document.getElementById("scenePause").addEventListener("click", () => {
            preference = root.classList.contains("scene-paused") ? "on" : "off";
            try { localStorage.setItem(key, preference); } catch {}
            syncMotion();
        });
    });
})();

document.addEventListener("DOMContentLoaded", () => {
    const scene = document.querySelector(".background");
    const motion = matchMedia("(any-pointer: fine)");
    let x = 0, y = 0, targetX = 0, targetY = 0;
    let leadX = 0, leadY = 0;
    let frame = 0, lastTime = 0;

    function enabled() {
        return motion.matches && !document.body.matches(".inner-page") && !document.documentElement.classList.contains("scene-paused");
    }

    function animate(time) {
        frame = 0;
        if (!enabled()) return;
        // Two smoothing stages preserve velocity when the pointer reverses.
        // Cap long frames to prevent jumps after a stalled tab.
        const step = Math.min(40, Math.max(0, time - lastTime)) / 105;
        lastTime = time;
        const decay = Math.exp(-step);
        x = targetX + (x - targetX + step * (leadX - targetX)) * decay;
        y = targetY + (y - targetY + step * (leadY - targetY)) * decay;
        leadX = targetX + (leadX - targetX) * decay;
        leadY = targetY + (leadY - targetY) * decay;
        if (Math.max(Math.abs(targetX - x), Math.abs(targetY - y),
                     Math.abs(targetX - leadX), Math.abs(targetY - leadY)) > .001) {
            frame = requestAnimationFrame(animate);
        } else {
            x = leadX = targetX;
            y = leadY = targetY;
        }
        scene.style.setProperty("--pan-x", x);
        scene.style.setProperty("--pan-y", y);
    }

    function aim(nextX, nextY) {
        if (!enabled()) return;
        targetX = nextX;
        targetY = nextY;
        if (!frame) {
            lastTime = performance.now();
            frame = requestAnimationFrame(animate);
        }
    }

    const center = () => aim(0, 0);
    window.addEventListener("pointermove", event => {
        if (event.pointerType === "mouse") {
            aim(2 * event.clientX / innerWidth - 1, 2 * event.clientY / innerHeight - 1);
        }
    });
    document.documentElement.addEventListener("pointerleave", center);
    window.addEventListener("blur", center);
    window.addEventListener("hashchange", center);
    motion.addEventListener("change", center);
    document.getElementById("scenePause").addEventListener("click", center);
});
