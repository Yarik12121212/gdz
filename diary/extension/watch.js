(() => {
    if (globalThis.diaryWatcher) return;
    let timer, last, lastVisit=0;
    async function read() {
        if (document.hidden || !chrome.runtime?.id) return;
        try {
            if (!(await chrome.storage.local.get("enabled")).enabled) return;
            const data=DiaryTables.collect(document,true);
            if (!data) return;
            if(Date.now()-lastVisit>300000 && document.querySelector("a,button,[role=menuitem]")){
                lastVisit=Date.now();
                chrome.runtime.sendMessage({type:"diary-visit"}).catch(()=>{});
            }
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
        document.removeEventListener("load",onFrame,true);
        chrome.storage.onChanged.removeListener(onChange);
        delete globalThis.diaryWatcher;
    }
    function onChange(changes) {
        if (changes.enabled && !changes.enabled.newValue) stop();
    }
    function onFrame(event) {
        if (event.target.matches?.("iframe,frame")) queue();
    }
    document.addEventListener("load",onFrame,true);
    globalThis.diaryWatcher=true;
    chrome.storage.onChanged.addListener(onChange);
    observer.observe(document.body,{subtree:true,childList:true,characterData:true});
    document.addEventListener("visibilitychange",queue);
    window.addEventListener("pageshow",queue);
    queue();
})();
