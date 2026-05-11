// let base = 'http://192.168.66.150/mock/31';
let base = '';

let timer = null;

function getQrcode() {
    $.ajax({
        type: "POST",
        url: `${base}/weixinmp/site/get-login-qr`,
        success: function ({ code, data }) {
            if (code == 0) {
                $("#qrcode img").removeAttr('src').removeClass("loading").attr("src", `https://mp.weixin.qq.com/cgi-bin/showqrcode?ticket=${encodeURIComponent(data.ticket)}`)
                queryLoginStatus(data.ticket);
            }
        }
    });
}

function queryLoginStatus(ticket) {
    if (timer) {
        clearInterval(timer);
    }
    timer = setInterval(() => {
        $.ajax({
            type: "POST",
            url: `${base}/weixinmp/site/get-login-status`,
            data: { ticket },
            timeout: 3000,
            success: function ({ code, data }) {
                if (code == 0) {
                    if (data.status) {
                        clearInterval(timer);
                        $("#qrcode .cover").hide();
                        if (data["is_new_user"]) {
                            //回传 “用户注册” 转化数据
                            window.uetq = window.uetq || [];
                            window.uetq.push('event', 'signup', {});
                            if (typeof zhuge != 'undefined') {
                                zhuge.identify(data['username']);
                                zhuge.track('用户注册');
                                zhuge.setUserProperties({
                                    'userType': '三方',
                                    'userPlatform':'pc',
                                    'thirdType': '微信'
                                }, () => {
                                    if (data['jump-url']) {
                                        window.location.href = data['jump-url'];
                                    }
                                });
                            } else {
                                if (data['jump-url']) {
                                    window.location.href = data['jump-url'];
                                }
                            }
                        } else {
                            if (typeof zhuge != 'undefined') {
                                zhuge.track('用户登录', {}, () => {
                                    if (data['jump-url']) {
                                        window.location.href = data['jump-url'];
                                    }
                                });
                            } else {
                                if (data['jump-url']) {
                                    window.location.href = data['jump-url'];
                                }
                            }
                        }
                    }
                } else {
                    $("#qrcode .cover").show();
                    clearInterval(timer);
                }
            }
        });
    }, 3000);
}

$("#qrcode .get-qrcode").click(function () {
    $("#qrcode .cover").hide();
    $("#qrcode img").removeAttr('src').addClass("loading").attr("src", "./images/tool/loading.gif");
    setTimeout(function () {
        getQrcode();
    }, 100)
});

let tab = localStorage.getItem("last_login_tab") ? localStorage.getItem("last_login_tab") : "wechat";

$(".login-wrapper ul li").click(function () {
    tab = $(this).data().tab;
    if (tab) {
        $(this).addClass("active").siblings().removeClass("active");
        $(".login-wrapper .item."+ tab +"").show().siblings().hide();
        localStorage.setItem("last_login_tab", tab);
    }
    if (tab == "wechat") { getQrcode() }
});

$(".login-wrapper ul li[data-tab="+ tab +"]").click();

function qqJsLogin(url, pos='') {
    let width = 700;
    let height = 420;
    let left = (screen.availWidth) / 2 ;
    if (pos) {  left = (screen.availWidth - width) / 2 }
    window.open(url, "TencentLogin", `width=${width}, height=${height}, left=${left}, top=150, menubar=0, scrollbars=1, resizable=1, status=1, titlebar=0, toolbar=0, location=1`);
}
const app = typeof(Vue) != "undefined" ? new Vue({
    el:"#phone-login-form",
    data() {
        return {
            formData: {
                phone_num: '',
                phone_code: '',
                captcha: ''
            },
            errors: {
                phone_num: '',
                phone_code: '',
                login_error: ''
            },
            isPhoneVoid: false,
            isSendCaptcha: false,
            sendCaptchaBtn: false,
            countdown: 60,
            captcha:''
        };
    },
    methods: {
        validatePhone() {
            const phone = this.formData.phone_num.trim();
            this.errors.phone_num = '';
            if (!phone) {
                this.errors.phone_num = '手机号码不能为空';
                return false;
            }
            const phoneRegex = /^1[3-9]\d{9}$/;
            if (!phoneRegex.test(phone)) {
                this.errors.phone_num = '手机号是无效的';
                return false;
            }
            return true;
        },
        validateCaptcha(){
            const phone_aptcha = this.formData.phone_code.trim();
            this.errors.phone_code = '';
            if (!phone_aptcha) {
                this.errors.phone_code = '验证码不能为空';
                return false;
            }
            return true;
        },
        gtSignUpCheck(e){
            $.ajax({
                url: "/api/sms/login",
                type: "post",
                data : {'phone':this.formData.phone_num,'captcha':e},
                dataType: "json",
                success: ((data)=>{
                    if(data.code != 0){
                        this.errors.phone_code = data.msg;
                    }else{
                        this.errors.phone_code = '';
                        this.sendCaptchaBtn = true;
                        this.setTime();
                    }
                }),
                error:((e)=>{
                    console.log(e);
                })
            });
        },
        setTime(){
            if (this.countdown == 0) {
                this.countdown = 60;
                this.sendCaptchaBtn = false;
                return false;
            } else {
                this.countdown--;
            }
            setTimeout(()=> {
                this.setTime();
            },1000);
        },
        sendVerifyCode(){
            this.isPhoneVoid = this.validatePhone();
            if(this.isPhoneVoid){
                try {
                    let captcha = new TencentCaptcha('2022033193', (res) => {
                        if (res.ret === 0) {
                            this.formData.captcha = JSON.stringify({ "randstr": res.randstr, "ticket": res.ticket });
                            this.$nextTick(() => {
                                this.gtSignUpCheck(this.formData.captcha);
                            })
                        }else{
                            this.sendCaptchaBtn = false;
                        }
                    }, { needFeedBack: false });
                    captcha.show();
                } catch (error) {
                    let appid = '2022033193';
                    let ticket = 'terror_1001_' + appid + Math.floor(new Date().getTime() / 1000);
                    let randstr =  '@'+ Math.random().toString(36).substr(2);
                    this.formData.captcha = JSON.stringify({ randstr, ticket });
                    this.gtSignUpCheck(this.formData.captcha);
                }
            }
        },
        async handleSubmit() {
            this.isPhoneVoid = this.validatePhone();
            this.isSendCaptcha = this.validateCaptcha();
            if(this.isPhoneVoid && this.isSendCaptcha){
                try {
                    let captcha = new TencentCaptcha('2022033193', (res) => {
                        if (res.ret === 0) {
                            this.captcha = JSON.stringify({ "randstr": res.randstr, "ticket": res.ticket });
                            this.$nextTick(() => {
                                this.phoneLogin(this.captcha);
                            })
                        }
                    }, { needFeedBack: false });
                    captcha.show();
                } catch (error) {
                    let appid = '2022033193';
                    let ticket = 'terror_1001_' + appid + Math.floor(new Date().getTime() / 1000);
                    let randstr =  '@'+ Math.random().toString(36).substr(2);
                    this.captcha = JSON.stringify({ randstr, ticket });
                    this.phoneLogin(this.captcha);
                }
            }
        },
        phoneLogin(e){
            $.ajax({
                url: "/api/user/sms-login",
                type: "post",
                data : {'phone_num':this.formData.phone_num,'verify_code': this.formData.phone_code,'captcha':e},
                dataType: "json",
                success: ((data)=>{
                    if(data.code == 0){
                        this.errors.login_error = '';
                        zhuge.track('用户登录', {}, () => {
                            if (data.data['jump-url']) {
                                window.location.href = data.data['jump-url'];
                            }
                        });
                    }else{
                        this.errors.login_error = data.msg;
                    }
                }),
                error:((e)=>{
                    console.log(e);
                })
            });
        }
    }
}) : [];