import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  HiChevronLeft,
  HiShoppingBag,
  HiLocationMarker,
  HiCheckCircle,
  HiSparkles,
  HiOutlineTruck,
  HiOutlineHome,
} from 'react-icons/hi';
import {
  fetchCustomerSellerStorefront,
  fetchMerchantStorefrontProducts,
  getMarketCart,
  getMarketplaceWishlist,
  addToMarketplaceWishlist,
  removeFromMarketplaceWishlist,
} from '../api/productApi';
import { isCustomerAuthenticated } from '../api/customerApi';
import ProductCard from '../components/market/ProductCard';
import MarketCartDrawer from '../components/market/MarketCartDrawer';
import '../components/market/market-web.css';

export default function SellerStorefrontPage() {
  const { sellerId, merchantId } = useParams();
  const navigate = useNavigate();

  const [storefront, setStorefront] = useState(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [wishlistIds, setWishlistIds] = useState([]);
  const [cartCount, setCartCount] = useState(0);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [cartTab, setCartTab] = useState('cart');

  const loadStorefront = async (offset = 0, append = false) => {
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError('');
    try {
      const data = merchantId
        ? await fetchMerchantStorefrontProducts(merchantId, { limit: 20, offset })
        : await fetchCustomerSellerStorefront(sellerId, { limit: 20, offset });
      setStorefront(data);
      const nextList = Array.isArray(data.products) ? data.products : [];
      setProducts((prev) => (append ? [...prev, ...nextList] : nextList));
    } catch (err) {
      setError(err.message || 'Could not load seller storefront.');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    if (sellerId || merchantId) loadStorefront(0, false);
    getMarketCart().then((items) => setCartCount(Array.isArray(items) ? items.length : 0));
    if (isCustomerAuthenticated()) {
      getMarketplaceWishlist()
        .then((res) => setWishlistIds((res?.items || []).map((it) => String(it.product_id || it.id))))
        .catch(() => {});
    }
    const onCartChanged = (e) => setCartCount(Array.isArray(e.detail) ? e.detail.length : 0);
    window.addEventListener('logo-cart-changed', onCartChanged);
    return () => window.removeEventListener('logo-cart-changed', onCartChanged);
  }, [sellerId, merchantId]);

  const handleToggleWishlist = async (productId) => {
    const pid = String(productId);
    if (!isCustomerAuthenticated()) return;
    if (wishlistIds.includes(pid)) {
      setWishlistIds((prev) => prev.filter((id) => id !== pid));
      await removeFromMarketplaceWishlist(pid).catch(() => {});
    } else {
      setWishlistIds((prev) => [...prev, pid]);
      await addToMarketplaceWishlist(pid).catch(() => {});
    }
  };

  const sellerName = storefront?.seller_name || 'Verified Seller';
  const sellerAvatar = storefront?.seller_avatar || '';
  const sellerCity = storefront?.seller_city || 'Kerala';
  const isMerchantSeller = storefront?.seller_type === 'MERCHANT' && storefront?.merchant_id;

  return (
    <div className="mkt-page-wrapper">
      {/* ── Top Navbar matching MarketplacePage ── */}
      <header className="mkt-navbar">
        <div className="mkt-container">
          <div className="mkt-navbar-inner">
            {/* Left: Back & Title */}
            <div className="mkt-nav-left">
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="mkt-nav-back-btn"
                title="Go Back"
              >
                <HiChevronLeft size={20} />
              </button>
              <div className="mkt-nav-title-group">
                <div className="mkt-nav-title-row">
                  <h1 className="mkt-nav-title">{sellerName}</h1>
                  <span className="mkt-nav-verified-badge">
                    <HiSparkles size={12} />
                    {isMerchantSeller ? 'Verified Merchant Store' : 'Verified Seller Store'}
                  </span>
                </div>
                <p className="mkt-nav-subtitle">
                  {sellerCity} · {storefront?.total ?? products.length} Live Products
                </p>
              </div>
            </div>

            {/* Right: Actions */}
            <div className="mkt-nav-actions">
              <button
                type="button"
                onClick={() => navigate('/marketplace')}
                className="mkt-btn-secondary"
              >
                <HiShoppingBag size={16} />
                <span>Marketplace</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCartTab('track');
                  setIsCartOpen(true);
                }}
                className="mkt-btn-secondary"
              >
                <HiOutlineTruck size={16} />
                <span>My Orders</span>
              </button>

              {isMerchantSeller && (
                <button
                  type="button"
                  onClick={() => navigate(`/merchant/${storefront.merchant_id}`)}
                  className="mkt-btn-sell"
                >
                  <HiOutlineHome size={16} />
                  <span>View Shop</span>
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
        </div>
      </header>

      <main className="mkt-container" style={{ paddingTop: 22, paddingBottom: 60 }}>
        {loading ? (
          <div style={{ padding: 60, textAlign: 'center', color: '#64748b', fontWeight: 700 }}>
            Loading seller storefront...
          </div>
        ) : error ? (
          <div style={{ padding: 28, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 16, textAlign: 'center', color: '#b91c1c', fontWeight: 700 }}>
            {error}
          </div>
        ) : (
          <>
            {/* Seller Profile Banner Card */}
            <div
              style={{
                background: 'linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%)',
                borderRadius: 20,
                padding: '24px 26px',
                color: '#ffffff',
                marginBottom: 24,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 16,
                boxShadow: '0 14px 32px rgba(37, 99, 235, 0.22)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                {sellerAvatar ? (
                  <img
                    src={sellerAvatar}
                    alt={sellerName}
                    style={{
                      width: 68,
                      height: 68,
                      borderRadius: '50%',
                      objectFit: 'cover',
                      border: '3px solid rgba(255,255,255,0.45)',
                      background: '#fff',
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: 68,
                      height: 68,
                      borderRadius: '50%',
                      background: 'rgba(255,255,255,0.2)',
                      border: '3px solid rgba(255,255,255,0.4)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 26,
                      fontWeight: 900,
                    }}
                  >
                    {sellerName.charAt(0).toUpperCase()}
                  </div>
                )}

                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <h1 style={{ margin: 0, fontSize: 22, fontWeight: 900 }}>{sellerName}</h1>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '3px 10px',
                        borderRadius: 999,
                        background: 'rgba(255,255,255,0.2)',
                        fontSize: 11.5,
                        fontWeight: 800,
                      }}
                    >
                      <HiCheckCircle size={13} />
                      {isMerchantSeller ? 'Verified Merchant Store' : 'Verified Seller'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 6, fontSize: 13, opacity: 0.92 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <HiLocationMarker size={15} /> {sellerCity}
                    </span>
                    <span>•</span>
                    <span>{storefront?.total ?? products.length} Live Products</span>
                  </div>
                </div>
              </div>

              {isMerchantSeller && (
                <button
                  type="button"
                  onClick={() => navigate(`/merchant/${storefront.merchant_id}`)}
                  style={{
                    background: '#ffffff',
                    color: '#1e40af',
                    border: 'none',
                    borderRadius: 12,
                    padding: '10px 18px',
                    fontSize: 13,
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  View Merchant Page →
                </button>
              )}
            </div>

            {/* Storefront Locked / Empty / Products Grid */}
            {products.length === 0 ? (
              <div style={{ padding: 48, background: '#fff', borderRadius: 18, border: '1px solid #e2e8f0', textAlign: 'center' }}>
                <HiShoppingBag size={36} color="#94a3b8" />
                <h3 style={{ margin: '10px 0 6px', fontSize: 18, fontWeight: 800, color: '#0f172a' }}>
                  {storefront?.enabled ? 'No Approved Products Yet' : 'No Products Listed Yet'}
                </h3>
                <p style={{ margin: 0, fontSize: 13.5, color: '#64748b' }}>
                  Check back soon for approved products listed by {sellerName}.
                </p>
              </div>
            ) : (
              <>
                <div className="mkt-grid">
                  {products.map((prod) => (
                    <ProductCard
                      key={prod.id}
                      product={prod}
                      isWishlisted={wishlistIds.includes(String(prod.id))}
                      onToggleWishlist={handleToggleWishlist}
                    />
                  ))}
                </div>

                {storefront?.has_more && (
                  <div style={{ display: 'flex', justifyContent: 'center', marginTop: 28 }}>
                    <button
                      type="button"
                      disabled={loadingMore}
                      onClick={() => loadStorefront(products.length, true)}
                      style={{
                        padding: '11px 28px',
                        borderRadius: 12,
                        border: 'none',
                        background: '#2563eb',
                        color: '#fff',
                        fontSize: 14,
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      {loadingMore ? 'Loading more...' : 'Load More Products'}
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </main>

      <MarketCartDrawer isOpen={isCartOpen} initialTab={cartTab} onClose={() => setIsCartOpen(false)} />
    </div>
  );
}
