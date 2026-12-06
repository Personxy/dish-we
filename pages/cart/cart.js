const app = getApp();
import api from "../../utils/api"; // 引入API模块
const PLAN_CONFIRMATION_TEMPLATE_ID = "xJTrGONBchtYFBgfuZ1aX4jw31H-VY9_LlTYm4rE_eI";
const PLAN_REMINDER_TEMPLATE_ID = "9UgUWTupmdwwVOAzwqr37aKO-bW2oORGb273OGi-UTc";

function isSubscribed(result, templateId) {
  const choice = result?.[templateId];
  return choice === "accept" || choice === "acceptWithAudio";
}

Page({
  data: {
    cartItems: [], // 购物车商品
    cartCount: 0,

    remark: "", // 备注
    remarkLength: 0, // 备注长度
    mode: "", // TDesign 选择器模式标识
    datetimeVisible: false, // 控制日期时间选择器显隐
    datetime: 0, // 选中的时间戳（ms）
    datetimeText: "", // 显示在 t-cell 的文本
    wechatNotifications: false,
    isSubmitting: false, // 是否正在提交
  },

  onLoad: function () {
    this.setData({ datetime: Date.now() });
  },

  onShow: function () {
    // 获取购物车数据
    this.getCartItems();
  },

  // 获取购物车数据
  getCartItems: function () {
    const cartItems = app.getCartItems();
    this.setData({
      cartItems,
      cartCount: app.getCartCount(),
    });
  },

  // 增加商品数量
  increaseItemCount: function (e) {
    const id = e.currentTarget.dataset.id;
    let { cartItems } = this.data;

    const index = cartItems.findIndex((item) => item.id === id);
    if (index > -1) {
      cartItems[index].count = Number(cartItems[index].count || 0) + 1;
      app.setCartItems(cartItems);

      this.getCartItems();
    }
  },

  // 减少商品数量
  decreaseItemCount: function (e) {
    const id = e.currentTarget.dataset.id;
    let { cartItems } = this.data;

    const index = cartItems.findIndex((item) => item.id === id);
    if (index > -1) {
      if (cartItems[index].count > 1) {
        cartItems[index].count = Number(cartItems[index].count || 0) - 1;
        app.setCartItems(cartItems);
      } else {
        // 数量为1时，询问是否删除
        wx.showModal({
          title: "提示",
          content: "确定从计划中移除这道菜吗？",
          success: (res) => {
            if (res.confirm) {
              cartItems.splice(index, 1);
              app.setCartItems(cartItems);

              this.getCartItems();
            }
          },
        });
        return;
      }

      this.getCartItems();
    }
  },

  // 清空购物车
  clearCart: function () {
    wx.showModal({
      title: "提示",
      content: "确定要清空当前计划吗？",
      success: (res) => {
        if (res.confirm) {
          app.clearCart();

          this.getCartItems();
        }
      },
    });
  },

  // 备注输入事件
  onRemarkInput: function (e) {
    const remark = e.detail.value;
    this.setData({
      remark,
      remarkLength: remark.length,
    });
  },

  // 打开 TDesign 选择器
  showPicker: function (e) {
    const { mode } = e?.currentTarget?.dataset || {};
    this.setData({
      mode: mode,
      [`${mode}Visible`]: true,
    });
  },

  // 关闭 TDesign 选择器
  hidePicker: function () {
    const { mode } = this.data;
    this.setData({
      [`${mode}Visible`]: false,
    });
  },

  // 确认选择（格式化为 YYYY-MM-DD HH:mm:ss）
  onConfirm: function (e) {
    const { value } = e?.detail || {};
    const { mode } = this.data;
    const dateValue = typeof value === "string" ? value.replace(/^(\d{4}-\d{2}-\d{2}) /, "$1T") : value;
    const d = new Date(dateValue);
    if (Number.isNaN(d.getTime())) return;
    const pad = (n) => (n < 10 ? `0${n}` : `${n}`);
    const txt = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(
      d.getMinutes(),
    )}:${pad(d.getSeconds())}`;
    this.setData({
      [mode]: d.getTime(),
      [`${mode}Text`]: txt,
    });
    this.hidePicker();
  },

  // 列变化（可用于联动日志或自定义处理）
  onColumnChange: function (e) {
    // e.detail.value 为当前各列的值
  },

  // 预览购物车图片
  previewCartImage: function (e) {
    const currentUrl = e.currentTarget.dataset.url;
    const urls = (this.data.cartItems || []).map((item) => item?.image?.url).filter((u) => !!u);
    wx.previewImage({ current: currentUrl, urls: urls.length ? urls : [currentUrl] });
  },

  // 去点餐
  goToOrder: function () {
    wx.switchTab({
      url: "/pages/order/order",
    });
  },

  onWechatNotificationsChange(e) {
    this.setData({ wechatNotifications: e.detail.value });
  },

  async submitOrder() {
    if (this.data.isSubmitting) return;

    if (this.data.cartItems.length === 0) {
      wx.showToast({
        title: "请先选菜",
        icon: "none",
      });
      return;
    }

    const token = wx.getStorageSync("token");
    if (!token) {
      app.ensureLogin();
      return;
    }

    const scheduled = !!this.data.datetimeText;
    const scheduledTime = scheduled ? new Date(this.data.datetime) : null;
    if (scheduled && !(scheduledTime.getTime() > Date.now())) {
      wx.showToast({ title: "请选择未来的制作时间", icon: "none" });
      return;
    }

    const notificationsRequested = this.data.wechatNotifications;
    this.setData({ isSubmitting: true });

    // 准备订单数据
    const items = this.data.cartItems.map((item) => ({
      dish: item.id, // 菜品ID
      quantity: item.count, // 数量
    }));

    // 构建API请求数据
    const orderData = {
      items: items,
      scheduledTime: scheduledTime?.toISOString() ?? null,
      customRemark: this.data.remark || "", // 自定义备注
      // 可以添加其他可选字段
      // contactPhone: app.globalData.userInfo?.phone, // 如果有用户信息，可以添加联系电话
      // paymentMethod: "wechat" // 默认支付方式
    };

    if (notificationsRequested) {
      const tmplIds = [PLAN_CONFIRMATION_TEMPLATE_ID];
      if (scheduled) tmplIds.push(PLAN_REMINDER_TEMPLATE_ID);
      const result = await new Promise((resolve) => {
        wx.requestSubscribeMessage({
          tmplIds,
          success: resolve,
          fail: () => resolve({}),
        });
      }).catch(() => ({}));
      orderData.confirmByWechat = isSubscribed(result, PLAN_CONFIRMATION_TEMPLATE_ID);
      orderData.notifyByWechat = scheduled && isSubscribed(result, PLAN_REMINDER_TEMPLATE_ID);
    }

    wx.showLoading({ title: "提交中...", mask: true });

    // 调用创建订单API
    return api.orders
      .createOrder(orderData)
      .then((res) => {
        // 隐藏加载提示
        wx.hideLoading();

        if (res.success) {
          app.clearCart();

          this.getCartItems();
          this.setData({ isSubmitting: false, wechatNotifications: false });

          let title = "制作计划已保存";
          if (notificationsRequested) {
            const enabled = [];
            if (res.data?.confirmation) enabled.push("确认");
            if (res.data?.reminder) enabled.push("提醒");
            title = enabled.length
              ? "计划已保存，已开启" + enabled.join("和") + "通知"
              : "计划已保存，微信通知未开启";
          }

          wx.switchTab({
            url: "/pages/myOrder/myOrder",
            complete: () => wx.showToast({ title, icon: notificationsRequested ? "none" : "success" }),
          });

          // 可以将订单信息保存到全局数据中，方便在订单页面显示
          if (res.data) {
            app.globalData.lastOrder = res.data;
          }
        } else {
          throw new Error(res.error?.message || res.error || "保存制作计划失败");
        }
      })
      .catch((err) => {
        // 隐藏加载提示
        wx.hideLoading();

        console.error("下单失败", err);
        this.setData({
          isSubmitting: false,
        });

        // 根据错误状态码显示不同的错误信息
        let errorMsg = "保存制作计划失败";
        if (err.statusCode === 400) {
          errorMsg = "参数错误，请检查订单信息";
        } else if (err.statusCode === 401) {
          errorMsg = "登录已过期，请重新登录";
          // 可以跳转到登录页
        } else if (err.statusCode === 404) {
          errorMsg = "菜品或备注模板不存在";
        } else if (err.statusCode === 409) {
          errorMsg = "菜品已下架或库存不足";
        }

        wx.showToast({
          title: err.message || errorMsg,
          icon: "none",
          duration: 2000,
        });
      });
  },
});
