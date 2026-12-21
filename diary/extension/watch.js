(() => {
    if (globalThis.diaryWatcher) return;
    let timer, last;
    async function read() {
        if (document.hidden || !chrome.runtime?.id) return;
        try {
            if (!(await chrome.storage.local.get("enabled")).enabled) return;
            const data=DiaryTables.collect();
            if (!data) return;
            const fingerprint=JSON.stringify(data);
            if (fingerprint===last) return;
            if (await DiaryStore.save(data,true)) last=fingerprint;
        } catch { /* The browser may have revoked access or unloaded the extension. */ }
    }
    function queue() {
        clearTimeout(timer);
        timer=setTimeout(read,900);
    }
    const observer=new MutationObserver(queue);
    function stop() {
        observer.disconnect();
        clearTimeout(timer);
        document.removeEventListener("visibilitychange",queue);
        window.removeEventListener("pageshow",queue);
        chrome.storage.onChanged.removeListener(onChange);
        delete globalThis.diaryWatcher;
    }
    function onChange(changes) {
        if (changes.enabled && !changes.enabled.newValue) stop();
    }
    globalThis.diaryWatcher=true;
    chrome.storage.onChanged.addListener(onChange);
    observer.observe(document.body,{subtree:true,childList:true,characterData:true});
    document.addEventListener("visibilitychange",queue);
    window.addEventListener("pageshow",queue);
    queue();
})();
