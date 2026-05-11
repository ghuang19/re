let base = '';
const systemNoticeManager = new SystemNotice();
const app =  new Vue({
    el: "#paper",
    data() {
        return{
            fileKey:'',
            notPublishedPage:true,
            years:[],
            publishedYear:'',
            notUploadPage: false,
            publishedPage: true,
            disabled: false,
            systemNotice:'',
            year: '',
            title: '',
            author: '',
            content: '',
            isYear: false,
            isTitle: false,
            isAuthor: false,
            isContent: false,
            msg: null,
            isRotating: false,
            upload_status: '',
            fileData: {
                fileName:'',
                fileSize:''
            },
            parseData:{},
            progressRate: 0,
            uploadRequest: null,
            radioValue: "file",
            fileCount: 0,
            textContent: '',
            channel:'submit',
        }
    },
    computed:{
        textCount() {
            return this.textContent.replace(/\s+/g,'').length;
        },
        textMaxCount() {
            return 100000 + this.textContent.replace(/[^\s]/g,'').length;
        },
        matchedNotices() {
            if (!this.systemNotice) return [];
            const notices = JSON.parse(this.systemNotice);
            return notices.filter(notice =>
                notice.channels.includes(this.channel) && notice.pcContent.trim() !== ''
            );
        },

    },
    mounted() {
        $(".loading").hide();
        this.getYears();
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
        getYears(){
            let yearData = [];
            for (let i = 1995; i <= new Date().getFullYear(); i++) {
                yearData.push(i);
            }
            this.years = yearData.reverse();
        },
        publishedTab(){
            this.publishedPage = false;
            this.notUploadPage = true;
            window.location.href="/upload";
        },
        checkYearValue(){
            this.isYear = this.year == '';
        },
        checkTitleValue(){
            this.isTitle = this.title == '';
        },
        checkAuthorValue(){
            this.isAuthor = this.author == '';
        },
        showModal(msg) {
            this.msg = msg;
            $("#modal-tip").modal('show');
        },
        radioToText(){
            this.radioValue = 'text';
        },
        viewContent(){
            $('#files-txt').modal('show');
        },
        cancelUpload() {
            if (this.uploadRequest && this.uploadRequest.readyState < 4) {
                this.uploadRequest.abort();
                this.reUpload();
            }
        },
        changeInputFile(file){
            let ext = file.name.substring(file.name.lastIndexOf('.') + 1).toLowerCase();
            if (ext != 'doc' &&  ext != 'docx' &&  ext != 'pdf') {
                this.reUpload();
                return this.showModal('仅支持.doc、.docx或者.pdf格式的文件！');
            }
            if (file.size >= 30 * 1024 * 1024) {
                this.reUpload();
                return this.showModal('上传的文件必须小于30兆！');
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
            this.upload_status = 'loading';
            sessionStorage.setItem('pFileData',JSON.stringify(this.fileData));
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
                    this.analysisReq(data.file_key);
                },
                error: ()=> {
                    this.upload_status = 'error';
                }
            });
        },
        analysisReq(key) {
            $.ajax({
                type:'POST',
                url:'/api/paper/parse',
                dataType: 'json',
                data:{key:key,'method':"sign"},
                success: (({status,data,msg})=>{
                    if(status == 0){
                        this.parseData = data;
                        sessionStorage.setItem('pParseData',JSON.stringify(this.parseData))
                        this.fileCount = data.contentLenght;
                        this.upload_status = 'success';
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
            if (this.$refs.inputFile) {
                this.$refs.inputFile.value = '';
            }
        },
        preSubmitBtn(e){
            if(e){
                e.preventDefault();
            }
            if(!this.year){
                this.isYear = true;
            }
            if(!this.title){
                this.isTitle = true;
            }
            if(!this.author){
                this.isAuthor = true;
            }else{
                this.author = this.author.trim();
            }
            if(!this.content){
                this.isConent = true;
            }
            let l = this.radioValue == 'text' ? this.textCount : this.fileCount;
            let massage = '';
            if (l == 0) {
                massage = '论文内容不能为空！';
                return this.showModal(massage);
            }
            if (l < 1000) {
                massage = `当前长度：${l}&nbsp;&nbsp;&nbsp;&nbsp;内容过短！<br/>注：内容长度应在1000字～10万字，系统按照Word字数统计里面的字符数(不计空格)计算。`;
                return this.showModal(massage);
            }
            if (l > 100000) {
                massage = `当前长度：${l}&nbsp;&nbsp;&nbsp;&nbsp;内容过长！<br/>注：内容长度应在1000字～10万字，系统按照Word字数统计里面的字符数(不计空格)计算。`;
                return this.showModal(massage);
            }
            if(!this.isYear && !this.isTitle && !this.isAuthor && !massage){
                let publishedData =  $("form#paperForm").serializeArray();
                sessionStorage.setItem('publishedData',JSON.stringify(publishedData));
                location.href ='/panel/index/published';
            }

        },
    }
});