globalThis.DiaryStore = {
    async save(data, automatic=false) {
        const updates={};
        for (const type of ["grades","lessons"]) {
            const rows=data?.[type];
            if (rows?.length && rows.length<=2000) updates[type]={rows,updated:Date.now()};
        }
        if (!Object.keys(updates).length) return false;
        if (automatic && !(await chrome.storage.local.get("enabled")).enabled) return false;
        await chrome.storage.local.set(updates);
        return true;
    }
};
