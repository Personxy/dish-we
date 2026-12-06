import { categories, dishes } from "../../utils/api";

Page({
  data: {
    categories: [],
    isLoading: true,
    loadError: false,
    isSorting: false,
    categoriesBeforeSort: [],
    showCategoryModal: false,
    categoryForm: { id: "", name: "" },
    busy: false,
  },

  onLoad() {
    if (!this.isAdmin()) {
      wx.switchTab({ url: "/pages/order/order" });
      return;
    }
    this.loadCategories();
  },

  isAdmin() {
    return !!wx.getStorageSync("token") && wx.getStorageSync("userInfo")?.role === "admin";
  },

  async loadCategories() {
    this.setData({ isLoading: true, loadError: false });
    try {
      const res = await categories.getCategories({ withDishCount: true });
      if (!res.success) throw new Error("获取分类失败");
      this.setData({ categories: res.data || [] });
    } catch (error) {
      this.setData({ loadError: true });
    } finally {
      this.setData({ isLoading: false });
    }
  },

  showAddCategory() {
    this.setData({ showCategoryModal: true, categoryForm: { id: "", name: "" } });
  },

  editCategory(e) {
    const { id, name } = e.currentTarget.dataset.category;
    this.setData({ showCategoryModal: true, categoryForm: { id, name } });
  },

  closeCategoryModal() {
    if (!this.data.busy) this.setData({ showCategoryModal: false });
  },

  onCategoryNameInput(e) {
    this.setData({ "categoryForm.name": e.detail.value });
  },

  saveCategory() {
    const { id, name } = this.data.categoryForm;
    const data = { name: name.trim() };
    if (!data.name) {
      wx.showToast({ title: "请输入分类名称", icon: "none" });
      return;
    }
    this.saveChange(
      () => id ? categories.updateCategory(id, data) : categories.createCategory(data),
      id ? "分类已更新" : "分类已添加",
      { showCategoryModal: false },
    );
  },

  deleteCategory(e) {
    const category = e.currentTarget.dataset.category;
    if (!this.isAdmin() || this.data.busy) return;
    if (category.dishCount > 0) {
      wx.showModal({ title: "分类中还有菜品", content: "请先将菜品移到其他分类。", showCancel: false });
      return;
    }
    wx.showModal({
      title: "删除分类",
      content: "确定删除「" + category.name + "」吗？",
      confirmColor: "#e34d59",
      success: ({ confirm }) => {
        if (!confirm) return;
        this.saveChange(async () => {
          const res = await dishes.getDishes({ category: category.id, limit: 1 });
          if (!res.success || !Array.isArray(res.data)) throw new Error("无法确认分类是否为空");
          if (res.data.length) throw new Error("请先将菜品移到其他分类");
          return categories.deleteCategory(category.id);
        }, "分类已删除");
      },
    });
  },

  toggleSortMode() {
    if (this.data.isSorting) {
      const orders = this.data.categories.map((category, index) => ({ id: category.id, sortOrder: index }));
      this.saveChange(() => categories.updateCategoryOrder(orders), "排序已保存", { isSorting: false });
    } else {
      this.setData({ isSorting: true, categoriesBeforeSort: this.data.categories.slice() });
    }
  },

  cancelSorting() {
    if (!this.data.busy) this.setData({ isSorting: false, categories: this.data.categoriesBeforeSort });
  },

  onCategorySort(e) {
    this.setData({ categories: e.detail.list });
  },

  async saveChange(action, message, result = {}) {
    if (this.data.busy || !this.isAdmin()) return;
    this.setData({ busy: true });
    wx.showLoading({ title: "保存中…", mask: true });
    try {
      const res = await action();
      if (!res.success) throw new Error(res.error?.message || "操作失败");
      this.setData(result);
      this.getOpenerEventChannel().emit("categoriesChanged");
      await this.loadCategories();
      wx.hideLoading();
      wx.showToast({ title: message, icon: "success" });
    } catch (error) {
      wx.hideLoading();
      wx.showToast({ title: error.message || "操作失败", icon: "none" });
    } finally {
      this.setData({ busy: false });
    }
  },
});
