// let base = 'http://192.168.66.150/mock/31';
let based = '';
let time = null
// 点击登入
function getLogin(phoneValue,passWord,captcha) {
    console.log(phoneValue,passWord,'898989')

    $.ajax({
        type: "POST",
        url: `${based}/site/login-by-ajax`,
        data: {
            phone_num:phoneValue,
            password:passWord,
            captcha:captcha
            },
        success: function ({ code, data,msg }) {
            if (code == 0) {
                console.log(data.url,'7878788')
                window.location.href = data.url;
            }else if(code== 500){
                // console.log(msg,557777)
                // $("#phonePassword").text(msg)
                // ;
                phonePassword.innerHTML = msg;
                phonePassword.style.display = 'block'
            }
        }
    });
}

$("#btn_login").click(function () {
    let phoneValue = $('#phone').val();
    let passWord = $('#password').val();
    const phoneNunber = document.getElementById('phoneNunber');
    const phonePassword = document.getElementById('phonePassword');
    const phoneNum = document.getElementById('phoneNum');
    const phoneCode = document.getElementById('phoneCode');
    var phonePattern = /^[1]([3-9])[0-9]{9}$/;
    phoneNunber.style.display = 'none';
    phonePassword.style.display = 'none';
    phoneNum.style.display = 'none';
    phoneCode.style.display = 'none';
    phonePassword.innerHTML = ''
    // var regmobile = /^((13[0-9])|(15[^4,\D])|(18[0-9])|(17[0-9]))\d{8}$/;
    if(phoneValue == ''){
        phoneNum.style.display = 'block'
        return false;
    }else if  (passWord == ''){
        phoneCode.style.display = 'block'
        return false;
    }
    if(!phonePattern.test(phoneValue)){
        phoneNunber.style.display = 'block'
        return false;
    }else {
        try {
            let captcha = new TencentCaptcha('2022033193', (res) => {
                if (res.ret === 0) {
                     let captcha = JSON.stringify({ "randstr": res.randstr, "ticket": res.ticket });
                        getLogin(phoneValue,passWord ,captcha)

                }
            }, { needFeedBack: false });
            captcha.show();
        } catch (error) {
            let appid = '2022033193';
            let ticket = 'terror_1001_' + appid + Math.floor(new Date().getTime() / 1000);
            let randstr =  '@'+ Math.random().toString(36).substr(2);
            let captcha = JSON.stringify({ randstr, ticket });
            getLogin(phoneValue,passWord ,captcha)
        }

    }


})


// 点击显示隐藏链接
document.querySelectorAll('.paper_show').forEach(button => {
    button.addEventListener('click', function() {
        // const list = document.querySelectorAll('.paper_styleone ');
        const list = document.querySelector('.paper_styleone ');

        list.classList.toggle('hidden'); // 切换隐藏类

    });
});
document.querySelectorAll('.paper_down').forEach(button => {
    button.addEventListener('click', function() {
        // const list = document.querySelectorAll('.paper_styleone ');
        const list = document.querySelector('.paper_styletwo ');

        list.classList.toggle('hidden'); // 切换隐藏类

    });
});
document.addEventListener("DOMContentLoaded", function() {
    // 获取所有需要折叠的 <ul>
    const ulList = document.querySelectorAll('.collapsible-list');

    ulList.forEach(ul => {
        const liElements = ul.querySelectorAll('li');
        if (liElements.length === 0) return;

        // 从 data-visible-items 读取要显示的项数（默认13）
        const visibleItems = parseInt(ul.dataset.visibleItems) || 13;
        const toggleIndex = visibleItems - 1;

        for (let i = toggleIndex; i < liElements.length; i++) {
            liElements[i].style.display = 'none';
        }

        // 如果需要折叠，添加箭头框
        if (liElements.length > toggleIndex) {
            const arrowBox = document.createElement('div');
            arrowBox.className = 'arrow-box-data';
            arrowBox.setAttribute('data-arrow', 'down');
            arrowBox.innerHTML = `<div class="arrow"></div>`;

            // 初始插入到最后一个可见 <li> 的a里
            liElements[toggleIndex - 1].appendChild(arrowBox);

            arrowBox.addEventListener('click', function() {
                const isHidden = liElements[toggleIndex].style.display === 'none';

                // 切换显示/隐藏
                for (let i = toggleIndex; i < liElements.length; i++) {
                    liElements[i].style.display = isHidden ? 'flex' : 'none';
                }

                // 切换箭头方向
                const arrow = this.querySelector('.arrow');
                if (isHidden) {
                    this.setAttribute('data-arrow', 'up');
                    this.innerHTML = `<div class="arrow"></div>`;
                } else {
                    this.setAttribute('data-arrow', 'down');
                    this.innerHTML = `<div class="arrow"></div>`;
                }

                const newArrow = this.querySelector('.arrow');
                if (newArrow) {
                    arrowBox.appendChild(newArrow);
                }

                // 移动箭头框到新的位置
                const currentLastLi = isHidden
                    ? liElements[liElements.length - 1]
                    : liElements[toggleIndex - 1];

                this.remove();
                currentLastLi.appendChild(this);
            });
        }
    });
});
$('.nav .dropdown').mouseenter(function(){
    $(this).addClass('open');
});
$('.nav .dropdown').mouseleave(function(){
    $(this).removeClass('open');
});
