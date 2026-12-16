import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  HiShoppingBag,
  HiLocationMarker,
  HiSearch,
  HiX,
  HiChevronLeft,
  HiSparkles,
  HiOutlineAdjustments,
  HiOutlineTruck,
  HiPlus,
  HiHeart,
} from 'react-icons/hi';
import {
  fetchPublicProducts,
  fetchProductCategories,
  getMarketCart,
  addToMarketCart,
  getMarketplaceWishlist,
  addToMarketplaceWishlist,
  removeFromMarketplaceWishlist,
} from '../api/productApi';
import ProductCard from '../components/market/ProductCard';
import MarketCartDrawer from '../components/market/MarketCartDrawer';
import DeliveryAddressModal, { KERALA_DISTRICTS } from '../components/market/DeliveryAddressModal';
import CustomerAddProductModal from '../components/products/CustomerAddProductModal';
import MobileAccountModal from '../components/MobileAccountModal';
import {
  isCustomerAuthenticated,
  getStoredCustomerUser,
  fetchCustomerProfile,
} from '../api/customerApi';
import {
  fetchMyActiveSubscriptions,
  hasActiveSellerSubscription,
} from '../api/subscriptionApi';
import '../components/market/market-web.css';

const CATEGORY_ICONS = {
  'Kerala Kasavu Sarees': '✨',
  'Fashion & Traditional Wear': '👗',
  'Organic & Agro Products': '🌿',
  'Traditional Spices': '🌶️',
  'Handicrafts & Decor': '🏺',
  'Jewellery & Accessories': '💍',
  'Home & Kitchen': '🏠',
  'Health & Beauty': '🧴',
  'Electronics & Accessories': '📱',
  'Other Local Goods': '📦',
};

const SORT_OPTIONS = [
  { id: 'newest', label: 'Newest First' },
  { id: 'price_asc', label: 'Price: Low to High' },
  { id: 'price_desc', label: 'Price: High to Low' },
  { id: 'discount', label: 'Top Discounts' },
];

const PRICE_RANGES = [
  { id: 'all', label: 'All Prices', min: null, max: null },
  { id: 'under_500', label: 'Under ₹500', min: 0, max: 500 },
  { id: '500_2000', label: '₹500 - ₹2,000', min: 500, max: 2000 },
  { id: '2000_10000', label: '₹2,000 - ₹10,000', min: 2000, max: 10000 },
  { id: 'above_10000', label: 'Above ₹10,000', min: 10000, max: null },
];

export default function MarketplacePage({ listingChannel = null }) {
  const isShoppingMode = String(listingChannel || '').toUpperCase() === 'SHOP_SELL';
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [customerUser, setCustomerUser] = useState(() =>
    isCustomerAuthenticated() ? getStoredCustomerUser() : null
  );
  const [activeSubData, setActiveSubData] = useState(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accountModalSection, setAccountModalSection] = useState('hub');
  const [accountPrompt, setAccountPrompt] = useState('');

  const [products, setProducts] = useState([]);
  const [categoriesList, setCategoriesList] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '');
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get('category') || 'all');
  const [selectedDistrict, setSelectedDistrict] = useState(searchParams.get('district') || 'All Kerala');
  const [selectedPriceRange, setSelectedPriceRange] = useState('all');
  const [sortBy, setSortBy] = useState('newest');

  // Cart & Wishlist
  const [cartCount, setCartCount] = useState(0);
  const [wishlistIds, setWishlistIds] = useState(new Set());
  const [showLikedOnly, setShowLikedOnly] = useState(false);

  // Modals & Drawers
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [cartTab, setCartTab] = useState('cart');
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const openCustomerAuth = (section = 'customer-login', prompt = '') => {
    setAccountModalSection(section);
    setAccountPrompt(prompt);
    setAccountModalOpen(true);
  };

  const syncCustomerAccount = async () => {
    if (!isCustomerAuthenticated()) {
      setCustomerUser(null);
      setActiveSubData(null);
      setWishlistIds(new Set());
      setShowLikedOnly(false);
      return;
    }
    const stored = getStoredCustomerUser();
    if (stored) setCustomerUser(stored);
    const [profile, subs] = await Promise.all([
      fetchCustomerProfile().catch(() => null),
      fetchMyActiveSubscriptions().catch(() => null),
    ]);
    if (profile) setCustomerUser(profile);
    if (subs) setActiveSubData(subs);
  };

  useEffect(() => {
    syncCustomerAccount();
    window.addEventListener('customer-session-changed', syncCustomerAccount);
    window.addEventListener('storage', syncCustomerAccount);
    return () => {
      window.removeEventListener('customer-session-changed', syncCustomerAccount);
      window.removeEventListener('storage', syncCustomerAccount);
    };
  }, []);

  const canCreateProduct =
    isCustomerAuthenticated() && hasActiveSellerSubscription(customerUser, activeSubData);

  // Load Categories & Products
  const loadData = async () => {
    setIsLoading(true);
    try {
      const [cats, prods, cart, wish] = await Promise.all([
        fetchProductCategories(listingChannel ? { listing_channel: listingChannel } : {}).catch(() => []),
        fetchPublicProducts(listingChannel ? { listing_channel: listingChannel } : {}).catch(() => []),
        getMarketCart().catch(() => []),
        getMarketplaceWishlist().catch(() => null),
      ]);

      setCategoriesList(cats || []);
      setProducts(prods || []);
      setCartCount((cart || []).reduce((sum, it) => sum + Number(it.quantity || 1), 0));

      if (wish?.items && Array.isArray(wish.items)) {
        setWishlistIds(new Set(wish.items.map((it) => String(it.product_id || it.id))));
      }
    } catch (err) {
      console.warn('Failed to load marketplace data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [listingChannel]);

  // Real-time synchronization
  useEffect(() => {
    const handleCartChanged = (e) => {
      const items = e?.detail || [];
      setCartCount(items.reduce((sum, it) => sum + Number(it.quantity || 1), 0));
    };
    const handleRefresh = () => loadData();

    window.addEventListener('logo-cart-changed', handleCartChanged);
    window.addEventListener('logo:refresh_products', handleRefresh);

    return () => {
      window.removeEventListener('logo-cart-changed', handleCartChanged);
      window.removeEventListener('logo:refresh_products', handleRefresh);
    };
  }, []);

  // Wishlist Toggle
  const handleToggleWishlist = async (productId) => {
    if (!isCustomerAuthenticated()) {
      openCustomerAuth('customer-login', 'Please sign in to save products to your Wishlist.');
      return;
    }
    const pId = String(productId);
    const newSet = new Set(wishlistIds);
    if (newSet.has(pId)) {
      newSet.delete(pId);
      setWishlistIds(newSet);
      await removeFromMarketplaceWishlist(pId);
      showToast('Removed from Wishlist');
    } else {
      newSet.add(pId);
      setWishlistIds(newSet);
      await addToMarketplaceWishlist(pId);
      showToast('Saved to Wishlist ❤️');
    }
  };

  // Quick Add to Cart
  const handleQuickAdd = async (product) => {
    if (!isCustomerAuthenticated()) {
      openCustomerAuth('customer-login', 'Sign in required: please sign in to add products and purchase.');
      return;
    }
    const itemPrice = Number(product.price || 0);
    const minQty = itemPrice > 0 && itemPrice < 150 ? Math.ceil(150 / itemPrice) : 1;
    await addToMarketCart(product, minQty, product.sizes?.[0] || 'Standard');
    showToast(`Added ${product.name} to cart! 🛍️`);
  };

  // Filter & Sort Logic
  const filteredProducts = useMemo(() => {
    let list = [...products];

    // Filter by Liked / Wishlist items
    if (showLikedOnly) {
      list = list.filter((p) => wishlistIds.has(String(p.id)));
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (p) =>
          (p.name || '').toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q) ||
          (p.sellerName || '').toLowerCase().includes(q) ||
          (p.district || '').toLowerCase().includes(q)
      );
    }

    if (selectedCategory && selectedCategory !== 'all') {
      const catLower = selectedCategory.toLowerCase();
      list = list.filter((p) => (p.category || '').toLowerCase().includes(catLower));
    }

    if (selectedDistrict && selectedDistrict !== 'All Kerala') {
      list = list.filter(
        (p) => (p.district || '').toLowerCase() === selectedDistrict.toLowerCase()
      );
    }

    const activeRange = PRICE_RANGES.find((r) => r.id === selectedPriceRange);
    if (activeRange) {
      if (activeRange.min !== null) list = list.filter((p) => Number(p.price || 0) >= activeRange.min);
      if (activeRange.max !== null) list = list.filter((p) => Number(p.price || 0) <= activeRange.max);
    }

    if (sortBy === 'price_asc') {
      list.sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
    } else if (sortBy === 'price_desc') {
      list.sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
    } else if (sortBy === 'discount') {
      list.sort((a, b) => Number(b.discountPercent || 0) - Number(a.discountPercent || 0));
    } else {
      list.sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
    }

    return list;
  }, [products, searchQuery, selectedCategory, selectedDistrict, selectedPriceRange, sortBy, showLikedOnly, wishlistIds]);

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('all');
    setSelectedDistrict('All Kerala');
    setSelectedPriceRange('all');
    setSortBy('newest');
    setShowLikedOnly(false);
  };

  const hasActiveFilters =
    searchQuery ||
    selectedCategory !== 'all' ||
    selectedDistrict !== 'All Kerala' ||
    selectedPriceRange !== 'all' ||
    sortBy !== 'newest' ||
    showLikedOnly;

  return (
    <div className="mkt-page-wrapper">
      {/* ── Top Navbar ── */}
      <header className="mkt-navbar">
        <div className="mkt-container">
          <div className="mkt-navbar-inner">
            {/* Left: Back & Title */}
            <div className="mkt-nav-left">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="mkt-nav-back-btn"
                title="Back to Home"
              >
                <HiChevronLeft size={20} />
              </button>
              <div className="mkt-nav-title-group">
                <div className="mkt-nav-title-row">
                  <h1 className="mkt-nav-title">{isShoppingMode ? 'Shopping' : 'Kerala Marketplace'}</h1>
                  <span className="mkt-nav-verified-badge">
                    <HiSparkles size={12} />
                    {isShoppingMode ? 'Seller & Storefront Shops' : 'Verified Local Sellers'}
                  </span>
                </div>
                <p className="mkt-nav-subtitle">
                  {isShoppingMode
                    ? 'Direct E-Commerce Storefronts from Verified Kerala Sellers'
                    : 'Kasavu Sarees, Malabar Spices, Organic Produce & Authentic Crafts'}
                </p>
              </div>
            </div>

            {/* Right: Actions */}
            <div className="mkt-nav-actions">
              <button
                type="button"
                onClick={() => openCustomerAuth(customerUser ? 'hub' : 'customer-login')}
                className="mkt-btn-secondary"
                title={customerUser ? 'Customer Account & Subscriptions' : 'Sign In / Register'}
              >
                <span>{customerUser ? customerUser.name || 'Account' : 'Sign In'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!isCustomerAuthenticated()) {
                    openCustomerAuth('customer-login', 'Please sign in to view your liked items.');
                    return;
                  }
                  setShowLikedOnly(!showLikedOnly);
                }}
                className={`mkt-btn-secondary ${showLikedOnly ? 'is-active' : ''}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: showLikedOnly ? '#fee2e2' : undefined,
                  color: showLikedOnly ? '#dc2626' : undefined,
                  borderColor: showLikedOnly ? '#f87171' : undefined,
                }}
                title="View Liked Products"
              >
                <HiHeart size={16} color={showLikedOnly || wishlistIds.size > 0 ? '#ef4444' : '#64748b'} />
                <span>Liked ({wishlistIds.size})</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!isCustomerAuthenticated()) {
                    openCustomerAuth('customer-login', 'Please sign in to view your orders.');
                    return;
                  }
                  setCartTab('track');
                  setIsCartOpen(true);
                }}
                className="mkt-btn-secondary"
              >
                <HiOutlineTruck size={16} />
                <span>My Orders</span>
              </button>

              {canCreateProduct ? (
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(true)}
                  className="mkt-btn-sell"
                >
                  <HiPlus size={16} />
                  <span>Create Product</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (!isCustomerAuthenticated()) {
                      openCustomerAuth('customer-login', 'Sign in first. Only customers with a ₹500 Subscription can create products.');
                    } else {
                      openCustomerAuth('subscriptions', 'Only customers with the ₹500 Seller Plan can create products.');
                    }
                  }}
                  className="mkt-btn-sell"
                  title="₹500 Seller Plan Required to Create Products"
                >
                  <HiPlus size={16} />
                  <span>₹500 Seller Plan</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setCartTab('cart');
                  setIsCartOpen(true);
                }}
                className="mkt-cart-trigger"
                title="View Shopping Cart"
              >
                <HiShoppingBag size={20} />
                {cartCount > 0 && <span className="mkt-cart-badge">{cartCount}</span>}
              </button>
            </div>
          </div>

          {/* Search & Location Bar */}
          <div className="mkt-search-bar-row">
            <div className="mkt-search-input-wrap">
              <HiSearch className="mkt-search-icon" />
              <input
                type="text"
                placeholder="Search Sarees, Spices, Handicrafts, Jewellery, Gadgets..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="mkt-search-input"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="mkt-search-clear-btn"
                >
                  <HiX size={16} />
                </button>
              )}
            </div>

            <div className="mkt-district-select-wrap">
              <HiLocationMarker className="mkt-pin-icon" />
              <select
                value={selectedDistrict}
                onChange={(e) => setSelectedDistrict(e.target.value)}
                className="mkt-district-select"
              >
                <option value="All Kerala">All Kerala (14 Districts)</option>
                {KERALA_DISTRICTS.map((dist) => (
                  <option key={dist} value={dist}>
                    {dist}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Categories Pills Row */}
        <div className="mkt-categories-nav">
          <div className="mkt-container">
            <div className="mkt-categories-scroll">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  setShowLikedOnly(false);
                }}
                className={`mkt-cat-pill ${selectedCategory === 'all' && !showLikedOnly ? 'is-active' : ''}`}
              >
                <span>✨</span>
                <span>All Products</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowLikedOnly(!showLikedOnly);
                  if (!showLikedOnly) setSelectedCategory('all');
                }}
                className={`mkt-cat-pill ${showLikedOnly ? 'is-active' : ''}`}
                style={showLikedOnly ? { background: '#ef4444', borderColor: '#ef4444', color: '#ffffff' } : {}}
              >
                <span>❤️</span>
                <span>Liked Items ({wishlistIds.size})</span>
              </button>

              {categoriesList.map((cat) => {
                const isSelected = selectedCategory === cat;
                const icon = CATEGORY_ICONS[cat] || '📦';
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`mkt-cat-pill ${isSelected ? 'is-active' : ''}`}
                  >
                    <span>{icon}</span>
                    <span>{cat}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      {/* ── Secondary Filter Bar: Price Range & Sorting ── */}
      <div className="mkt-subfilter-bar">
        <div className="mkt-container">
          <div className="mkt-subfilter-inner">
            <div className="mkt-price-chips">
              <span className="mkt-filter-label">Price:</span>
              {PRICE_RANGES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedPriceRange(r.id)}
                  className={`mkt-price-chip ${selectedPriceRange === r.id ? 'is-active' : ''}`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            <div className="mkt-sort-controls">
              <span className="mkt-product-count">
                <strong>{filteredProducts.length}</strong> items
              </span>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#64748b' }}>Sort:</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="mkt-sort-select"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {hasActiveFilters && (
                <button type="button" onClick={resetFilters} className="mkt-reset-btn">
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Main Responsive Product Grid ── */}
      <main className="mkt-container">
        {isLoading ? (
          <div className="mkt-product-grid">
            {[...Array(10)].map((_, i) => (
              <div
                key={i}
                className="mkt-card"
                style={{ padding: '12px', animation: 'pulse 1.5s infinite' }}
              >
                <div
                  style={{
                    width: '100%',
                    aspectRatio: '1 / 1',
                    background: '#e2e8f0',
                    borderRadius: '10px',
                    marginBottom: '10px',
                  }}
                />
                <div
                  style={{
                    height: '14px',
                    background: '#e2e8f0',
                    borderRadius: '4px',
                    width: '80%',
                    marginBottom: '6px',
                  }}
                />
                <div
                  style={{
                    height: '14px',
                    background: '#e2e8f0',
                    borderRadius: '4px',
                    width: '45%',
                  }}
                />
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          showLikedOnly ? (
            <div style={{ textAlign: 'center', padding: '80px 20px' }}>
              <div
                style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '50%',
                  background: '#fee2e2',
                  color: '#ef4444',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 16px',
                }}
              >
                <HiHeart size={34} />
              </div>
              <h3 style={{ fontSize: '18px', fontWeight: 800, margin: '0 0 6px', color: '#0f172a' }}>
                Your Wishlist is Empty
              </h3>
              <p
                style={{
                  fontSize: '13px',
                  color: '#64748b',
                  maxWidth: '360px',
                  margin: '0 auto 16px',
                }}
              >
                You haven't liked any items yet. Click the heart icon on any product to save it here!
              </p>
              <button
                type="button"
                onClick={() => setShowLikedOnly(false)}
                className="mkt-btn-buy-now"
                style={{
                  display: 'inline-flex',
                  padding: '10px 24px',
                  flex: 'unset',
                }}
              >
                Browse All Products
              </button>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '80px 20px' }}>
              <div
                style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '16px',
                  background: '#eff6ff',
                  color: '#2563eb',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 16px',
                }}
              >
                <HiOutlineAdjustments size={32} />
              </div>
              <h3 style={{ fontSize: '18px', fontWeight: 800, margin: '0 0 6px', color: '#0f172a' }}>
                No products found
              </h3>
              <p
                style={{
                  fontSize: '13px',
                  color: '#64748b',
                  maxWidth: '360px',
                  margin: '0 auto 16px',
                }}
              >
                We couldn't find any items matching your selected filters or search query.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                style={{
                  padding: '10px 20px',
                  fontSize: '13px',
                  fontWeight: 800,
                  color: '#ffffff',
                  background: '#2563eb',
                  border: 'none',
                  borderRadius: '10px',
                  cursor: 'pointer',
                }}
              >
                Reset All Filters
              </button>
            </div>
          )
        ) : (
          <div className="mkt-product-grid">
            {filteredProducts.map((prod) => (
              <ProductCard
                key={prod.id}
                product={prod}
                isWishlisted={wishlistIds.has(String(prod.id))}
                onToggleWishlist={handleToggleWishlist}
                onQuickAddToCart={handleQuickAdd}
                showSellerName={isShoppingMode}
              />
            ))}
          </div>
        )}
      </main>

      {/* ── Toast Notification ── */}
      {toastMessage && <div className="mkt-toast">{toastMessage}</div>}

      {/* ── Slide-Out Cart Drawer ── */}
      <MarketCartDrawer
        isOpen={isCartOpen}
        initialTab={cartTab}
        onClose={() => setIsCartOpen(false)}
        onOpenAddressModal={() => {
          if (!isCustomerAuthenticated()) {
            openCustomerAuth('customer-login', 'Please sign in first to add a delivery address.');
            return;
          }
          setIsAddressModalOpen(true);
        }}
        onRequireAuth={(msg) => openCustomerAuth('customer-login', msg || 'Please sign in to proceed to checkout.')}
      />

      {/* ── Delivery Address Modal ── */}
      <DeliveryAddressModal
        isOpen={isAddressModalOpen}
        onClose={() => setIsAddressModalOpen(false)}
        onAddressSaved={() => {
          showToast('Delivery address updated!');
        }}
      />

      {/* ── Add Product Modal (₹500 Subscriber Seller Only) ── */}
      <CustomerAddProductModal
        isOpen={isAddModalOpen && canCreateProduct}
        onClose={() => setIsAddModalOpen(false)}
        customerUser={customerUser}
        onProductCreated={() => {
          showToast('Product published successfully!');
          loadData();
        }}
      />

      {/* ── Mobile App Account / Auth / Subscriptions Modal ── */}
      <MobileAccountModal
        isOpen={accountModalOpen}
        onClose={() => {
          setAccountModalOpen(false);
          setAccountPrompt('');
        }}
        initialSection={accountModalSection}
        promptMessage={accountPrompt}
        onAuthSuccess={() => {
          syncCustomerAccount();
          showToast('Account synced!');
        }}
        onOpenCreateProduct={() => {
          setAccountModalOpen(false);
          setIsAddModalOpen(true);
        }}
        onOpenWishlist={() => {
          setAccountModalOpen(false);
          setShowLikedOnly(true);
        }}
      />
    </div>
  );
}
