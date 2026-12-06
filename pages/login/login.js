const app = getApp();

Page({
  data: {
    isLoading: false,
    returnUrl: "",
  },

  onLoad: function (options) {
    let url = "/pages/order/order";
    if (options && options.returnUrl) {
      url = decodeURIComponent(options.returnUrl);
    } else if (app.globalData.returnUrl) {
      url = app.globalData.returnUrl;
    }
    this.setData({
      returnUrl: url,
    });
  },

  // 处理登录按钮点击
  handleLogin: function () {
    if (this.data.isLoading) return;

    this.setData({
      isLoading: true,
    });

    // 调用app.js中的wechatLogin方法
    app
      .wechatLogin()
      .then((res) => {
        if (res.success && !res.isNewUser) {
          this.setData({
            isLoading: false,
          });
          const target = this.data.returnUrl || "/pages/order/order";
          const previous = getCurrentPages().slice(-2, -1)[0];
          app.globalData.returnUrl = null;
          if (previous && "/" + previous.route === target) {
            wx.navigateBack();
          } else if (["/pages/order/order", "/pages/myOrder/myOrder"].includes(target)) {
            wx.switchTab({ url: target });
          } else {
            wx.redirectTo({ url: target });
          }
        } else if (res.isNewUser) {
          // 新用户已经在app.js中跳转了，这里只需要停止loading
          this.setData({
            isLoading: false,
          });
        }
      })
      .catch((err) => {
        console.error("Login failed:", err);
        this.setData({
          isLoading: false,
        });
      });
  },

  handleCancel: function () {
    app.globalData.returnUrl = null;
    wx.navigateBack({ fail: () => wx.switchTab({ url: "/pages/order/order" }) });
  },
});
