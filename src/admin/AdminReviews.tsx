import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  RefreshCw,
  Search,
  Star,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ResilientImage } from '../components/ResilientImage';
import { ReviewAvatar } from '../components/ReviewAvatar';
import { useAdminApi, useAdminLiveSync, useAdminPermissions } from './adminApi';
import { translateServerError } from '../i18n';
import type { AdminReviewsResponse, ProductReview, ReviewStatus } from '../types';

type FilterTab = 'pending' | 'approved' | 'rejected' | 'all';

function formatDateTime(raw: string, isAr: boolean): string {
  if (!raw) return '—';
  const iso = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString(isAr ? 'ar-EG' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function StatusBadge({ status, isAr }: { status: ReviewStatus; isAr: boolean }) {
  if (status === 'approved') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
        <CheckCircle2 className="w-3 h-3" />
        <span>{isAr ? 'معتمد ومنشور' : 'Approved'}</span>
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200 text-[11px] font-semibold">
        <XCircle className="w-3 h-3" />
        <span>{isAr ? 'مرفوض' : 'Rejected'}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold">
      <Clock className="w-3 h-3" />
      <span>{isAr ? 'بانتظار الاعتماد' : 'Pending Approval'}</span>
    </span>
  );
}

function RatingStars({ rating, isAr }: { rating: number; isAr: boolean }) {
  return (
    <span
      className="inline-flex items-center gap-0.5"
      aria-label={isAr ? `${rating} من 5` : `${rating} out of 5`}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`w-3.5 h-3.5 ${
            star <= rating ? 'fill-[#F59E0B] text-[#F59E0B]' : 'fill-transparent text-neutral-300'
          }`}
          strokeWidth={1.6}
        />
      ))}
    </span>
  );
}

export function AdminReviews() {
  const { lang, t } = useStore();
  const isAr = lang === 'ar';
  const { adminFetch } = useAdminApi();
  const { can } = useAdminPermissions();
  const canModerate = can('reviews.moderate');
  const canDelete = can('reviews.delete');

  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [counts, setCounts] = useState({ all: 0, pending: 0, approved: 0, rejected: 0 });
  const [activeTab, setActiveTab] = useState<FilterTab>('pending');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [inspectReview, setInspectReview] = useState<ProductReview | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProductReview | null>(null);

  const loadReviews = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams();
        if (activeTab !== 'all') params.set('status', activeTab);
        if (search.trim()) params.set('search', search.trim());
        const qs = params.toString();
        const data = await adminFetch<AdminReviewsResponse>(`/api/admin/reviews${qs ? `?${qs}` : ''}`);
        setReviews(data.reviews || []);
        setCounts(data.counts || { all: 0, pending: 0, approved: 0, rejected: 0 });
      } catch (err) {
        setError(
          translateServerError(err instanceof Error ? err.message : '', lang) ||
            (isAr ? 'تعذر تحميل تقييمات المنتجات.' : 'Unable to load product reviews.')
        );
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [adminFetch, activeTab, search, isAr, lang]
  );

  useEffect(() => {
    void loadReviews(false);
  }, [loadReviews]);

  useAdminLiveSync(() => {
    void loadReviews(true);
  }, 15000);

  const notifySync = () => {
    try {
      window.dispatchEvent(new CustomEvent('bimmypo:db-updated'));
    } catch {
      // ignore
    }
  };

  const showFeedback = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 4000);
  };

  const handleStatusChange = async (review: ProductReview, nextStatus: ReviewStatus) => {
    if (busyId !== null) return;
    setBusyId(review.id);
    try {
      const res = await adminFetch<{ review: ProductReview; counts: AdminReviewsResponse['counts'] }>(
        `/api/admin/reviews/${review.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      if (res.counts) setCounts(res.counts);
      if (inspectReview?.id === review.id && res.review) {
        setInspectReview(res.review);
      }
      await loadReviews(true);
      notifySync();
      showFeedback(
        'success',
        nextStatus === 'approved'
          ? isAr
            ? 'تم اعتماد التقييم ونشره على صفحة المنتج.'
            : 'Review approved and published on the product page.'
          : isAr
          ? 'تم رفض التقييم وإخفاؤه من المتجر.'
          : 'Review rejected and hidden from the storefront.'
      );
    } catch (err) {
      showFeedback(
        'error',
        err instanceof Error ? err.message : isAr ? 'تعذر تحديث حالة التقييم.' : 'Failed to update review status.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || busyId !== null) return;
    const target = deleteTarget;
    setBusyId(target.id);
    try {
      const res = await adminFetch<{ success: boolean; counts: AdminReviewsResponse['counts'] }>(
        `/api/admin/reviews/${target.id}`,
        { method: 'DELETE' }
      );
      if (res.counts) setCounts(res.counts);
      setDeleteTarget(null);
      if (inspectReview?.id === target.id) setInspectReview(null);
      await loadReviews(true);
      notifySync();
      showFeedback('success', isAr ? 'تم حذف التقييم نهائيًا.' : 'Review permanently deleted.');
    } catch (err) {
      showFeedback(
        'error',
        err instanceof Error ? err.message : isAr ? 'تعذر حذف التقييم.' : 'Failed to delete review.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const tabs: Array<{ key: FilterTab; label: string; count: number; accent?: string }> = [
    {
      key: 'pending',
      label: isAr ? 'بانتظار الاعتماد' : 'Pending Approval',
      count: counts.pending,
      accent: 'amber',
    },
    {
      key: 'approved',
      label: isAr ? 'معتمد' : 'Approved',
      count: counts.approved,
      accent: 'emerald',
    },
    {
      key: 'rejected',
      label: isAr ? 'مرفوض' : 'Rejected',
      count: counts.rejected,
      accent: 'red',
    },
    {
      key: 'all',
      label: isAr ? 'الكل' : 'All Reviews',
      count: counts.all,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display admin-page-title font-bold text-[#111111]">
            {isAr ? 'إدارة تقييمات المنتجات' : 'Product Reviews'}
          </h1>
          <p className="text-xs sm:text-sm text-neutral-500 mt-0.5">
            {isAr
              ? 'راجع تقييمات العملاء قبل نشرها على صفحات المنتجات، وتحكم في الاعتماد أو الرفض أو الحذف.'
              : 'Inspect customer reviews before publishing them publicly, and manage approvals or removals.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadReviews(false)}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-4 min-h-[42px] sm:min-h-[40px] rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-100 cursor-pointer self-start sm:self-auto shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isAr ? 'تحديث' : 'Refresh'}</span>
        </button>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setActiveTab('pending')}
          className={`p-4 rounded-xl border text-start transition-colors cursor-pointer ${
            activeTab === 'pending'
              ? 'bg-amber-50/70 border-amber-300'
              : 'bg-white border-neutral-200 hover:border-neutral-300'
          }`}
        >
          <p className="text-[11px] font-semibold text-amber-800">{isAr ? 'بانتظار الاعتماد' : 'Pending Approval'}</p>
          <p className="font-display text-2xl font-bold text-[#111111] mt-1 tabular-nums">{counts.pending}</p>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('approved')}
          className={`p-4 rounded-xl border text-start transition-colors cursor-pointer ${
            activeTab === 'approved'
              ? 'bg-emerald-50/70 border-emerald-300'
              : 'bg-white border-neutral-200 hover:border-neutral-300'
          }`}
        >
          <p className="text-[11px] font-semibold text-emerald-700">{isAr ? 'معتمد ومنشور' : 'Approved'}</p>
          <p className="font-display text-2xl font-bold text-[#111111] mt-1 tabular-nums">{counts.approved}</p>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('rejected')}
          className={`p-4 rounded-xl border text-start transition-colors cursor-pointer ${
            activeTab === 'rejected'
              ? 'bg-red-50/70 border-red-300'
              : 'bg-white border-neutral-200 hover:border-neutral-300'
          }`}
        >
          <p className="text-[11px] font-semibold text-red-700">{isAr ? 'مرفوض' : 'Rejected'}</p>
          <p className="font-display text-2xl font-bold text-[#111111] mt-1 tabular-nums">{counts.rejected}</p>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('all')}
          className={`p-4 rounded-xl border text-start transition-colors cursor-pointer ${
            activeTab === 'all'
              ? 'bg-neutral-100 border-neutral-400'
              : 'bg-white border-neutral-200 hover:border-neutral-300'
          }`}
        >
          <p className="text-[11px] font-semibold text-neutral-600">{isAr ? 'إجمالي التقييمات' : 'Total Reviews'}</p>
          <p className="font-display text-2xl font-bold text-[#111111] mt-1 tabular-nums">{counts.all}</p>
        </button>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter Bar & Search */}
      <div className="bg-white rounded-2xl border border-neutral-200 p-3.5 sm:p-4 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {tabs.map((tab) => {
              const isSelected = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#111111] text-white'
                      : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200/80 hover:text-[#111111]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-bold tabular-nums flex items-center justify-center ${
                      isSelected
                        ? tab.key === 'pending' && tab.count > 0
                          ? 'bg-[#EC4858] text-white'
                          : 'bg-white/20 text-white'
                        : tab.key === 'pending' && tab.count > 0
                        ? 'bg-amber-200 text-amber-900'
                        : 'bg-white text-neutral-700'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-neutral-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isAr ? 'ابحث بالعميل أو المنتج أو النص...' : 'Search customer, product, or review...'}
              className="w-full h-10 ps-9 pe-3 rounded-xl border border-neutral-200 bg-neutral-50 text-xs text-[#111111] focus:outline-none focus:bg-white focus:border-[#111111]"
            />
          </div>
        </div>

        {/* Content List */}
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-neutral-500 text-xs">
            <Loader2 className="w-5 h-5 animate-spin text-[#111111]" />
            <span>{isAr ? 'جارٍ تحميل التقييمات...' : 'Loading reviews...'}</span>
          </div>
        ) : error ? (
          <div className="py-12 text-center space-y-3">
            <p className="text-xs font-medium text-red-600">{error}</p>
            <button
              type="button"
              onClick={() => void loadReviews(false)}
              className="px-4 py-2 rounded-xl bg-[#111111] text-white text-xs font-semibold cursor-pointer"
            >
              {isAr ? 'إعادة المحاولة' : 'Retry'}
            </button>
          </div>
        ) : reviews.length === 0 ? (
          <div className="py-14 text-center space-y-2">
            <Star className="w-8 h-8 text-neutral-300 mx-auto" />
            <p className="text-sm font-semibold text-[#111111]">
              {isAr ? 'لا توجد تقييمات في هذا القسم حاليًا' : 'No reviews in this view yet'}
            </p>
            <p className="text-xs text-neutral-500">
              {activeTab === 'pending'
                ? isAr
                  ? 'عندما يضيف عميل تقييمًا جديدًا من صفحة أي منتج، سيظهر هنا فورًا للمراجعة.'
                  : 'New customer reviews submitted from product pages will appear here awaiting approval.'
                : isAr
                ? 'جرّب التبديل بين حالات التقييم أو مسح البحث.'
                : 'Try switching status tabs or clearing your search filter.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-neutral-100">
            {reviews.map((rev) => {
              const isBusy = busyId === rev.id;
              return (
                <div
                  key={rev.id}
                  className="py-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4 hover:bg-neutral-50/70 transition-colors px-2 rounded-xl"
                >
                  {/* Left: Product Thumbnail + Review Content */}
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div className="w-14 h-14 rounded-xl bg-[#F4F5F7] border border-neutral-200 overflow-hidden shrink-0 flex items-center justify-center p-1">
                      {rev.product_image ? (
                        <ResilientImage
                          src={rev.product_image}
                          alt={rev.product_name || 'Product'}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <Star className="w-5 h-5 text-neutral-300" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <ReviewAvatar avatarId={rev.avatar_id} alt={rev.customer_name} size="sm" />
                        <span className="text-sm font-bold text-[#111111]">{rev.customer_name}</span>
                        <StatusBadge status={rev.status} isAr={isAr} />
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-700 tabular-nums">
                          <RatingStars rating={rev.rating} isAr={isAr} />
                          <span>{rev.rating}/5</span>
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-500">
                        <span className="font-semibold text-neutral-700">{rev.product_name}</span>
                        <span>•</span>
                        <time className="tabular-nums">{formatDateTime(rev.created_at, isAr)}</time>
                      </div>

                      <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed line-clamp-3 whitespace-pre-line">
                        {rev.message}
                      </p>
                    </div>
                  </div>

                  {/* Right: Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0 lg:pt-0.5">
                    <button
                      type="button"
                      onClick={() => setInspectReview(rev)}
                      className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-100 text-xs font-semibold cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{isAr ? 'معاينة' : 'Inspect'}</span>
                    </button>

                    {canModerate && rev.status !== 'approved' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleStatusChange(rev, 'approved')}
                        className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                        <span>{isAr ? 'اعتماد' : 'Approve'}</span>
                      </button>
                    )}

                    {canModerate && rev.status !== 'rejected' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleStatusChange(rev, 'rejected')}
                        className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{isAr ? 'رفض' : 'Reject'}</span>
                      </button>
                    )}

                    {canDelete && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setDeleteTarget(rev)}
                        aria-label={isAr ? 'حذف التقييم' : 'Delete review'}
                        className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{isAr ? 'حذف' : 'Delete'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Inspect Complete Review Modal */}
      {inspectReview && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setInspectReview(null)}
        >
          <div
            className="w-full max-w-lg max-h-[92dvh] bg-white rounded-t-2xl sm:rounded-2xl border border-neutral-200 shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-neutral-200 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="font-display text-base font-bold text-[#111111]">
                  {isAr ? 'معاينة تفاصيل التقييم' : 'Review Details'}
                </h2>
                <p className="text-[11px] text-neutral-500 tabular-nums">
                  #{inspectReview.id} • {formatDateTime(inspectReview.created_at, isAr)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectReview(null)}
                aria-label={t('aria.close')}
                className="w-10 h-10 sm:w-8 sm:h-8 rounded-lg hover:bg-neutral-100 flex items-center justify-center text-neutral-500 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto overscroll-contain flex-1">
              {/* Product Card */}
              <div className="flex items-center gap-3 p-3 rounded-xl bg-neutral-50 border border-neutral-200">
                <div className="w-14 h-14 rounded-lg bg-white border border-neutral-200 p-1 shrink-0 flex items-center justify-center">
                  {inspectReview.product_image ? (
                    <ResilientImage
                      src={inspectReview.product_image}
                      alt={inspectReview.product_name || 'Product'}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <Star className="w-5 h-5 text-neutral-300" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-neutral-500">{isAr ? 'المنتج المرتبط' : 'Product'}</p>
                  <p className="text-sm font-bold text-[#111111] truncate">{inspectReview.product_name}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl border border-neutral-200 flex items-center gap-3">
                  <ReviewAvatar avatarId={inspectReview.avatar_id} alt={inspectReview.customer_name} size="md" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-neutral-500">{isAr ? 'العميل' : 'Customer'}</p>
                    <p className="font-bold text-[#111111] mt-0.5 truncate">{inspectReview.customer_name}</p>
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-neutral-200 flex flex-col justify-center">
                  <p className="text-[11px] text-neutral-500">{isAr ? 'التقييم' : 'Rating'}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <RatingStars rating={inspectReview.rating} isAr={isAr} />
                    <span className="font-bold text-[#111111] tabular-nums">{inspectReview.rating} / 5</span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-neutral-600">{isAr ? 'نص التقييم الكامل' : 'Full Review Message'}</span>
                  <StatusBadge status={inspectReview.status} isAr={isAr} />
                </div>
                <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 text-sm text-[#111111] leading-relaxed whitespace-pre-line max-h-60 overflow-y-auto">
                  {inspectReview.message}
                </div>
              </div>
            </div>

            {(canDelete || canModerate) && (
              <div className="px-4 sm:px-5 py-3.5 pb-safe-lg bg-neutral-50 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
                {canDelete ? (
                  <button
                    type="button"
                    disabled={busyId === inspectReview.id}
                    onClick={() => setDeleteTarget(inspectReview)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-200 bg-white text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isAr ? 'حذف نهائي' : 'Delete'}</span>
                  </button>
                ) : (
                  <span />
                )}

                {canModerate && (
                  <div className="flex items-center gap-2">
                    {inspectReview.status !== 'rejected' && (
                      <button
                        type="button"
                        disabled={busyId === inspectReview.id}
                        onClick={() => void handleStatusChange(inspectReview, 'rejected')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{isAr ? 'رفض' : 'Reject'}</span>
                      </button>
                    )}
                    {inspectReview.status !== 'approved' && (
                      <button
                        type="button"
                        disabled={busyId === inspectReview.id}
                        onClick={() => void handleStatusChange(inspectReview, 'approved')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{isAr ? 'اعتماد ونشر' : 'Approve & Publish'}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Permanent Delete Confirmation Modal */}
      {deleteTarget && canDelete && (
        <div
          className="fixed inset-0 z-[60] bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => busyId === null && setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-sm bg-white rounded-2xl border border-neutral-200 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <h3 className="font-display text-base font-bold text-[#111111]">
                {isAr ? 'تأكيد حذف التقييم نهائيًا' : 'Delete Review Permanently?'}
              </h3>
              <p className="text-xs text-neutral-600 leading-relaxed">
                {isAr
                  ? `سيتم حذف تقييم "${deleteTarget.customer_name}" لمنتج "${deleteTarget.product_name}" نهائيًا ولن يمكن التراجع عن هذا الإجراء.`
                  : `This will permanently remove ${deleteTarget.customer_name}'s review for "${deleteTarget.product_name}" and recalculate the product's rating.`}
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-100 cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {busyId === deleteTarget.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isAr ? 'حذف نهائي' : 'Delete Permanently'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
