class SystemNotice {
    constructor() {
        this.systemNotice = null;
    }
    async querySystemNotice(callback) {
        try {
            $.ajax({
                type: "POST",
                url: '/api/system/notice-new',
                success: (res)=>{
                    if(res.code == 0){
                        const newNotice = JSON.stringify(res.data.notice);
                        const dataToStore = {
                            notice: newNotice,
                            timestamp: Date.now()
                        };
                        sessionStorage.setItem('systemNotice', JSON.stringify(dataToStore));
                        if (typeof callback === 'function') {
                            callback(newNotice);
                        }
                    }
                },
                error: (error) => {
                    if (typeof callback === 'function') {
                        callback('');
                    }
                }
            });

        } catch (error) {
            if (typeof callback === 'function') {
                callback('');
            }
        }
    }

    initialize(callback) {
        const parsedNotice = sessionStorage.getItem('systemNotice');
        if (parsedNotice) {
            const noticeData = JSON.parse(parsedNotice);
            if (Date.now() - noticeData.timestamp < 5 * 60 * 1000) {
                if (typeof callback === 'function') {
                    callback(noticeData.notice);
                }
            } else {
                this.querySystemNotice(callback);
            }
        } else {
            this.querySystemNotice(callback);
        }
    }
}

window.SystemNotice = SystemNotice;