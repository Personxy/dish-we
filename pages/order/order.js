const app = getApp();
import { dishes, categories } from "../../utils/api";

const DIFFICULTY = ["", "简单", "较简单", "中等", "较难", "困难"];
const AVATAR = "/images/default-avatar.png";
const PLAN_FLIGHT_DURATION = 480;

function formatDish(dish) {
  const ingredients = Array.isArray(dish.ingredients) ? dish.ingredients.filter((item) => item?.name) : [];
  return {
    ...dish,
    image: typeof dish.image === "string" ? { url: dish.image } : dish.image,
    ingredients,
    ingredientsText: ingredients.slice(0, 3).map((item) => item.name).join("、") + (ingredients.length > 3 ? " 等" : ""),
    difficultyLabel: DIFFICULTY[dish.difficulty] || "",
  };
}

Page({
  data: {
    categories: [],
    categoryId: "",
    searchInput: "",
    searchKeyword: "",
    filteredDishes: [],
    isLoading: false,
    listError: false,
    currentPage: 0,
    hasMore: false,
    cartCount: 0,
    planFlights: [],
    avatar: AVATAR,
    hasToken: false,
    isAdmin: false,
    showInactive: false,
    showDishDetail: false,
    currentDish: {},
    currentDishCount: 1,
  },

  onShow() {
    this.planFlightSession = {};
    const token = wx.getStorageSync("token") || "";
    const tokenChanged = this.menuToken !== token;
    this.menuToken = token;
    this.syncProfile();
    this.updateCartInfo();
    if (!token) return;
    if (tokenChanged) {
      app.getUserInfo().then(() => this.syncProfile());
    }

    const change = this.menuChange;
    this.menuChange = null;
    if (tokenChanged || change) {
      if (tokenChanged) this.setData({ showInactive: false, showDishDetail: false });
      this.loadCategories();
      this.loadDishes().then((loaded) => {
        if (loaded && change?.action === "created") this.offerSavedDish(change.dish);
      });
    }
  },

  onHide() {
    this.planFlightSession = null;
    if (this.data.planFlights.length) this.setData({ planFlights: [] });
  },

  onUnload() {
    this.planFlightSession = null;
  },

  syncProfile() {
    const hasToken = !!wx.getStorageSync("token");
    if (!hasToken) {
      this.menuToken = "";
      this.categoryRequest = null;
      this.listRequestId = (this.listRequestId || 0) + 1;
      this.setData({
        hasToken: false,
        isAdmin: false,
        avatar: AVATAR,
        showInactive: false,
        showDishDetail: false,
        currentDish: {},
        categories: [],
        categoryId: "",
        searchInput: "",
        searchKeyword: "",
        filteredDishes: [],
        currentPage: 0,
        hasMore: false,
        isLoading: false,
        listError: false,
      });
      return;
    }

    const profile = wx.getStorageSync("userInfo");
    const isAdmin = profile?.role === "admin";
    const wasShowingInactive = this.data.showInactive;
    this.setData({ hasToken: true, isAdmin, avatar: profile?.avatar || AVATAR });
    if (!isAdmin && wasShowingInactive) {
      this.setData({ showInactive: false, showDishDetail: false, filteredDishes: [] });
      this.loadDishes();
    }
  },

  async loadCategories() {
    const request = categories.getCategories();
    this.categoryRequest = request;
    try {
      const res = await request;
      if (this.categoryRequest !== request) return;
      if (!res.success) throw new Error("获取分类失败");
      const list = res.data || [];
      const { categoryId } = this.data;
      const categoryRemoved = categoryId && !list.some((item) => item.id === categoryId);
      this.setData({ categories: list });
      if (categoryRemoved) {
        this.setData({ categoryId: "", filteredDishes: [] });
        this.loadDishes();
      }
    } catch (error) {
      if (this.categoryRequest !== request) return;
      this.syncProfile();
      if (this.data.hasToken) wx.showToast({ title: "获取分类失败", icon: "none" });
    }
  },

  async loadDishes(loadMore = false) {
    const requestId = (this.listRequestId || 0) + 1;
    this.listRequestId = requestId;
    const { categoryId, searchKeyword, currentPage, isAdmin, showInactive } = this.data;
    const page = loadMore ? currentPage + 1 : 1;
    this.setData({ isLoading: true, listError: false });
    try {
      const res = await dishes.getDishes({
        page,
        limit: 10,
        sort: "createdAt:desc",
        category: categoryId,
        search: searchKeyword,
        isAvailable: isAdmin && showInactive ? undefined : true,
      });
      if (requestId !== this.listRequestId) return false;
      if (!res.success) throw new Error("获取菜品失败");

      const list = (res.data || []).filter((dish) => dish.id).map(formatDish);
      const pagination = res.pagination || {};
      this.setData({
        filteredDishes: loadMore ? this.data.filteredDishes.concat(list) : list,
        currentPage: page,
        hasMore: pagination.page < pagination.pages,
      });
      return true;
    } catch (error) {
      if (requestId !== this.listRequestId) return false;
      this.syncProfile();
      if (requestId !== this.listRequestId) return false;
      this.setData({ listError: true });
      return false;
    } finally {
      if (requestId === this.listRequestId) this.setData({ isLoading: false });
    }
  },

  retryDishes() {
    this.loadCategories();
    this.loadDishes();
  },

  selectCategory(e) {
    const categoryId = e.currentTarget.dataset.id;
    if (categoryId === this.data.categoryId && !this.data.searchKeyword) return;
    this.setData({ categoryId, searchInput: "", searchKeyword: "", filteredDishes: [] });
    this.loadDishes();
  },

  onSearchInput(e) {
    this.setData({ searchInput: e.detail.value });
  },

  onSearch() {
    this.setData({ categoryId: "", searchKeyword: this.data.searchInput.trim(), filteredDishes: [] });
    this.loadDishes();
  },

  clearSearch() {
    this.setData({ searchInput: "" });
    if (this.data.searchKeyword) this.onSearch();
  },

  loadMoreDishes() {
    if (this.data.hasMore && !this.data.isLoading && !this.data.listError) this.loadDishes(true);
  },

  openProfile() {
    if (!wx.getStorageSync("token")) {
      this.openLogin();
      return;
    }
    wx.navigateTo({ url: "/pages/userProfile/userProfile" });
  },

  openLogin() {
    wx.navigateTo({ url: "/pages/login/login?returnUrl=%2Fpages%2Forder%2Forder" });
  },

  openCategoryManager() {
    if (!this.data.isAdmin) return;
    wx.navigateTo({
      url: "/pages/dishManage/dishManage",
      events: { categoriesChanged: () => { this.menuChange = { action: "categories" }; } },
    });
  },

  showAdminActions() {
    if (!this.data.isAdmin) return;
    wx.showActionSheet({
      itemList: ["管理分类", this.data.showInactive ? "隐藏停用菜品" : "显示停用菜品"],
      success: ({ tapIndex }) => {
        if (tapIndex === 0) {
          this.openCategoryManager();
        } else {
          this.setData({ showInactive: !this.data.showInactive, filteredDishes: [] });
          this.loadDishes();
        }
      },
    });
  },

  addDish() {
    if (!this.data.isAdmin) return;
    if (!this.data.categories.length) {
      wx.showModal({
        title: "先新建分类",
        content: "菜品需要归入一个分类。",
        confirmText: "管理分类",
        success: ({ confirm }) => { if (confirm) this.openCategoryManager(); },
      });
      return;
    }
    this.openDishEditor();
  },

  editDish() {
    if (this.data.isAdmin && this.data.currentDish.id) this.openDishEditor(this.data.currentDish);
  },

  openDishEditor(dish) {
    const query = dish
      ? "?id=" + encodeURIComponent(dish.id)
      : "?categoryId=" + encodeURIComponent(this.data.categoryId);
    wx.navigateTo({
      url: "/pages/dishEdit/dishEdit" + query,
      events: {
        dishChanged: (change) => {
          this.menuChange = change;
          this.closeDishDetail();
        },
      },
      success: ({ eventChannel }) => {
        if (dish) eventChannel.emit("dishToEdit", dish);
      },
    });
  },

  offerSavedDish(dish) {
    if (this.data.filteredDishes.some((item) => dish.id ? item.id === dish.id : item.name === dish.name)) return;
    wx.showModal({
      title: "菜品已添加",
      content: "新菜品不在当前列表中。",
      cancelText: "留在列表",
      confirmText: "查看新菜",
      success: ({ confirm }) => {
        if (confirm) {
          this.setData({ searchInput: dish.name });
          this.onSearch();
        }
      },
    });
  },

  showDishDetail(e) {
    const dish = e.currentTarget.dataset.dish;
    const selected = app.getCartItems().find((item) => item.id === dish.id);
    this.setData({ currentDish: dish, currentDishCount: Number(selected?.count) || 1, showDishDetail: true });
  },

  closeDishDetail() {
    this.setData({ showDishDetail: false });
  },

  increaseDishCount() {
    this.setData({ currentDishCount: this.data.currentDishCount + 1 });
  },

  decreaseDishCount() {
    if (this.data.currentDishCount > 1) this.setData({ currentDishCount: this.data.currentDishCount - 1 });
  },

  confirmAddToCart() {
    const { currentDish, currentDishCount } = this.data;
    if (currentDish.isAvailable === false || !currentDish.id || currentDishCount < 1) return;
    const cartItems = app.getCartItems().slice();
    const index = cartItems.findIndex((item) => item.id === currentDish.id);
    const item = { ...currentDish, count: currentDishCount };
    if (index === -1) cartItems.push(item);
    else cartItems[index] = item;
    app.setCartItems(cartItems);
    this.updateCartInfo();
    this.closeDishDetail();
    wx.showToast({ title: "已加入计划", icon: "success" });
  },

  addToCart(e) {
    const dish = e.currentTarget.dataset.dish;
    if (dish.isAvailable === false) return;
    app.addToCart(dish);
    this.updateCartInfo();
    this.animateAddToPlan(e.currentTarget.id);
  },

  animateAddToPlan(buttonId) {
    const session = this.planFlightSession;
    if (!buttonId || !session) return;

    const query = wx.createSelectorQuery();
    query.select("#" + buttonId).boundingClientRect();
    query.select("#plan-flight-target").boundingClientRect();
    query.exec(([from, to]) => {
      if (this.planFlightSession !== session || !from?.width || !to?.width) return;

      const x = from.left + from.width / 2;
      const y = from.top + from.height / 2;
      const dx = to.left + to.width / 2 - x;
      const dy = to.top + to.height / 2 - y;
      const lift = Math.min(44, y / 2);
      const id = (this.planFlightId || 0) + 1;
      this.planFlightId = id;

      const style = [
        `left: ${x}px`,
        `top: ${y}px`,
        `--plan-flight-x: ${dx}px`,
        `--plan-flight-y: ${dy}px`,
        `--plan-flight-lift: ${-lift}px`,
        `--plan-flight-duration: ${PLAN_FLIGHT_DURATION}ms`,
      ].join("; ");
      this.setData({ planFlights: [...this.data.planFlights, { id, style }] });

      setTimeout(() => {
        if (this.planFlightSession === session) {
          this.setData({ planFlights: this.data.planFlights.filter((flight) => flight.id !== id) });
        }
      }, PLAN_FLIGHT_DURATION + 80);
    });
  },

  updateCartInfo() {
    this.setData({ cartCount: app.getCartCount() });
  },

  navigateToCart() {
    wx.navigateTo({ url: "/pages/cart/cart" });
  },

  previewImage(e) {
    const url = e.currentTarget.dataset.url;
    if (url) wx.previewImage({ current: url, urls: [url] });
  },
});
