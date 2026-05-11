let base = ''
const systemNoticeManager = new SystemNotice();
const app =  new Vue({
    el: "#paper",
    data() {
        return {
            notUploadPage: true,
            publishedPage: false,
            systemNotice: '',
            canSubmit: 0,
            submitPane: true,
            disabled: false,
            freeLimit: 0,
            // checkType: "ultimate",
            checkType: "free",
            title: "",
            author: "",
            showTitleBeforeTip: false,
            showAuthorBeforeTip: false,
            radioValue: "file",
            textContent: '',
            fileCount: 0,
            selfBuild: [],
            foldSelfBuild: false,
            paper: {
                title: "",
                author: "",
                checkType: "",
                contentLength: 0,
                couponList: [],
                discount: 1,
                price: 0,
                repeatPrice: 3,
                rechargeUrl: "",
                remainCount: 0,
                repeatOn: true,
                status: 1,
                freeCaptcha: true,
            },
            needFee: 0,
            discountFee: 0,
            couponId: "",
            reduceRepeat: true,
            captcha: '',
            submitdisabled: false,
            payment: {
                coverCode: false,
                showTip: false,
                status: '',
                message: '',
                order_id: '',
                hash_code: '',
            },
            timer: null,
            fileKey: '',
            isRotating: false,
            upload_status: '',
            fileData: {
                fileName:'',
                fileSize:''
            },
            parseData:{},
            progressRate: 0,
            isUploading: false,
            uploadRequest: null,
            isUserInputTitle: false,
            channel:'submit',
        }
    },
    computed: {
        isFree() {
            return this.paper.checkType == '免费版' ? true : false;
        },
        hasCheckFee() {
            return (this.reduceRepeat ? 0 : this.needFee) != this.discountFee;
        },
        hasDiscountAfterFee() {
            return this.reduceRepeat || Number(this.needFee) > Number(this.discountFee);
        },
        hasRemainCount() {
            return Number(this.discountFee) > Number(this.paper.remainCount);
        },
        hasCoupon() {
            return !this.isFree && !this.reduceRepeat && this.paper.discount == 1 && this.needFee != 0;
        },
        textCount() {
            return this.textContent.replace(/\s+/g,'').length;
        },
        textMaxCount() {
            return 150000 + this.textContent.replace(/[^\s]/g,'').length;
        },
        matchedNotices() {
            if (!this.systemNotice) return [];
            const notices = JSON.parse(this.systemNotice);
            return notices.filter(notice =>
                notice.channels.includes(this.channel) && notice.pcContent.trim() !== ''
            );
        },
    },
    watch: {
        reduceRepeat(n) {
            this.confirmSubmitButton();
            this.couponId = '';
            if (this.hasRemainCount) {
                this.getPayQRCode();
            } else {
                clearTimeout(this.timer);
            }
        },
        couponId(n) {
            this.confirmSubmitButton();
            if (this.hasRemainCount) {
                this.getPayQRCode();
            } else {
                clearTimeout(this.timer);
            }
        },
        foldSelfBuild(n) {
            if (!n) { this.switchSelectStatus(0) }
        }
    },
    created() {
        this.clearSessonStorage();
    },
    mounted() {
        $(".loading").hide();
        $("#paper").show();
        this.addEventListenerDrag();
        systemNoticeManager.initialize((msg) => {
            if (msg) {
                this.systemNotice = msg;
            }
        });
    },
    methods: {
        addEventListenerDrag() {
            let el = this.$refs.dragWrapper;
            if (!el) return;
            el.addEventListener('dragover', (e) => {
                e.preventDefault();
                el.classList.add('dragover');
            })
            el.addEventListener('dragleave', (e) => {
                e.preventDefault();
                el.classList.remove('dragover');
            })
            el.addEventListener('drop', (e) => {
                e.preventDefault();
                el.classList.remove('dragover');
                this.changeInputFile(e.dataTransfer.files[0]);
            })
        },
        radioToText(){
            this.radioValue = 'text';
        },
        cancelUpload() {
            if (this.uploadRequest && this.uploadRequest.readyState < 4) {
                this.uploadRequest.abort();
                this.reUpload();
            }
        },
        handleInput(){
            this.isUserInputTitle = false;
        },
        changeInputFile(file){

            let ext = file.name.substring(file.name.lastIndexOf('.') + 1).toLowerCase();
            if (ext != 'doc' &&  ext != 'docx' &&  ext != 'pdf') {
                this.reUpload();
                return modaltipVM.showModal('仅支持.doc、.docx或者.pdf格式的文件！');
            }
            if (file.size >= 30 * 1024 * 1024) {
                this.reUpload();
                return modaltipVM.showModal('上传的文件必须小于30兆！');
            }
            this.fileData.fileName = file.name;
            let fileSizeBytes = file.size;
            let fileSizeKB = fileSizeBytes / 1024;
            if (fileSizeBytes >= 1048576) {
                let fileSizeMB = fileSizeBytes / (1024 * 1024);
                this.fileData.fileSize = fileSizeMB.toFixed(2) + ` MB`;
            } else {
                this.fileData.fileSize = fileSizeKB.toFixed(2) + ` KB`;
            }
            sessionStorage.setItem('fileData',JSON.stringify(this.fileData));
            this.upload_status = 'loading';
            $.ajax({
                url: '/api/paper/get-upload-sign',
                dataType: 'json',
                data: {'ext': ext, 'title':file.name, "file_size":file.size},
                type: 'POST',
                success:(({code,data,msg})=>{
                    if(code == 0){
                        this.fileKey = data.file_key;

                        this.uploadFileToOSS(file, data);
                    }

                }),
            })
        },
        uploadFileToOSS(file, data){
            let formData = new FormData();
            formData.append('key', data.object_key);
            formData.append('policy', data.policy);
            formData.append('success_action_status', '200');
            formData.append('x-oss-signature-version', data.signature_version);
            formData.append('x-oss-credential', data.credential);
            formData.append('x-oss-date', data.date);
            formData.append('Content-Disposition', 'attachment;filename=' + file.name +';filename*=utf-8\'\'' + encodeURIComponent(file.name));
            formData.append('x-oss-signature', data.signature);
            formData.append('file',file);
            this.uploadRequest =  $.ajax({
                type: "POST",
                url: data.end_point,
                processData: false,
                contentType: false,
                data: formData,
                xhr: ()=> {
                    var xhr = new XMLHttpRequest();
                    xhr.upload.addEventListener("progress", (e)=> {
                        if (e.lengthComputable) {
                            let rate = parseInt((e.loaded / e.total) * 100);
                            this.progressRate =  rate;
                        }
                    });
                    return xhr;
                },
                success: ()=> {
                    this.upload_status = 'parseing';
                    this.analysisReq(file,data.file_key);
                },
                error: ()=> {
                    this.upload_status = 'error';
                }
            });
        },
        analysisReq(file,key) {
            let ext = file.name.substring(file.name.lastIndexOf('.') + 1).toLowerCase();
            $.ajax({
                type:'POST',
                url:'/api/paper/parse',
                dataType: 'json',
                data:{key:key,'method':"sign"},
                success: (({status,data,msg})=>{
                    if(status == 0){
                        this.parseData = data;
                        sessionStorage.setItem('parseData',JSON.stringify(data));
                        this.fileCount = data.contentLenght;
                        this.upload_status = 'success';
                        if(!this.title){
                            let _title = this.fileData.fileName.substring(0, this.fileData.fileName.lastIndexOf("."))
                            this.title = _title.length < 60 ? _title : _title.substring(0, 59);
                            this.isUserInputTitle = true;
                        }
                        if(ext == 'pdf'){
                            $('#files-txt').modal('show');
                        }
                    }else{
                        this.upload_status = 'error';
                    }
                }),
                error:()=>{
                    this.upload_status = 'error';
                }
            })
        },
        uploadBtn(){
            this.$refs.inputFile.click();
        },
        reUpload() {
            this.progressRate = 0;
            this.upload_status = '';
            this.filename = '';
            this.fileData = {};
            this.parseData = '';
            this.fileCount = 0;
            if(this.isUserInputTitle){
                this.title = '';
            }
            if (this.$refs.inputFile) {
                this.$refs.inputFile.value = '';
            }
        },
        clearSessonStorage(){
            sessionStorage.removeItem('fileData');
            sessionStorage.removeItem('parseData');
            sessionStorage.removeItem('notUploadData');
        },
        publishedTab(){
            this.publishedPage = true;
            this.notUploadPage = false;
            window.location.href="/published-upload";
        },
        backSubmitPane(e) {
            if (e) {
                e.preventDefault();
                if (this.title == '标题未输入') { this.title = '' }
                if (this.author == '佚名') { this.author = '' }
            }
            this.submitPane = true;
            this.canSubmit = 0;
            this.disabled = false;
            clearTimeout(this.timer);
        },
        async submitPaper(event) {
            event.preventDefault();
            if (this.canSubmit == 0) {
                let l = this.radioValue == 'text' ? this.textCount : this.fileCount;
                if (l == 0) {
                    return modaltipVM.showModal('论文内容不能为空！');
                }
                if (l < 300) {
                    return modaltipVM.showModal(`当前长度：${l}&nbsp;&nbsp;&nbsp;&nbsp;内容过短！<br><br>注：内容长度应在300字～15万字，系统按照Word字数统计里面的字符数(不计空格)计算。`, 'isl');
                }
                if (l > 150000) {
                    return modaltipVM.showModal(`当前长度：${l}&nbsp;&nbsp;&nbsp;&nbsp;内容过长！<br><br>注：内容长度应在300字～15万字，系统按照Word字数统计里面的字符数(不计空格)计算。`, 'isl');
                }
                if (this.title.trim() == '') { this.showTitleBeforeTip = true; this.title = '标题未输入'; }
                if (this.author.trim() == '') { this.showAuthorBeforeTip = true; this.author = '佚名'; }
                this.$nextTick(() => {
                    this.disabled = true;
                    this.randerSubmitPayment();
                })
            }
        },
        randerSubmitPayment() {
            let notUploadData =  $("form#paperForm").serializeArray();
            sessionStorage.setItem('notUploadData',JSON.stringify(notUploadData));
            location.href = "/panel/index";
        },
        switchSelectStatus(flag = 1) {
            this.selfBuild.forEach(s => { s.status = !!flag; });
        },
        selectReverse() {
            this.selfBuild.forEach(s => { s.status = !s.status; });
        },
    }
});


const modaltipVM = new Vue({
    el: "#modal-tip",
    data() {
        return {
            msg: '',
            iscnp: false,
            isl: false,
        }
    },
    computed: {
        textAlign() {
            return this.isl || this.iscnp ? 'text-left' : '';
        }
    },
    methods: {
        showModal(msg, type) {
            this.msg = msg;
            this.isl = false;
            this.iscnp = false;
            if (type == 'isl') {
                this.isl = true;
            } else if (type == 'iscnp') {
                this.iscnp = true;
            }
            $("#modal-tip").modal('show');
        },
        continueSubmit() {
            app.submitPane = false;
            document.documentElement.scrollTop = 0;
            if (!app.title) { app.title = '标题未输入'; }
            if (!app.author) { app.author = '佚名'; }
            app.confirmSubmitButton();
        }
    },
});

