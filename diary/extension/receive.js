chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (sender.id !== chrome.runtime.id || location.hash !== "#diary" ||
        message.type !== "lessons" || !document.querySelector("#scheduleImport")) return;
    document.dispatchEvent(new CustomEvent("iivanych-lessons", { detail: JSON.stringify(message.rows) }));
    reply(true);
});
