import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, CheckCircle2, Loader2, PenLine, Star, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { translateServerError, type Lang } from '../i18n';
import { apiFetch } from '../lib/localApi';
import { REVIEW_AVATARS, type ReviewAvatarId } from '../lib/reviewAvatars';
import { ReviewAvatar } from './ReviewAvatar';
import type { ProductReview, ProductReviewsResponse } from '../types';

interface ProductReviewsSectionProps {
  productSlug: string;
  productName: string;
  supportsVoice?: boolean;
  onSummaryChange?: (summary: { averageRating: number; totalReviews: number }) => void;
}

const EMPTY_BREAKDOWN: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

function createSubmissionKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `rev-${crypto.randomUUID()}`;
  }
  return `rev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function formatReviewDate(raw: string, isAr: boolean): string {
  if (!raw) return '';
  const iso = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return raw.slice(0, 10);
  return parsed.toLocaleDateString(isAr ? 'ar-EG' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function getRatingDescriptor(rating: number, isAr: boolean): string {
  if (isAr) {
    switch (rating) {
      case 1:
        return 'ضعيف';
      case 2:
        return 'مقبول';
      case 3:
        return 'جيد';
      case 4:
        return 'جيد جدًا';
      case 5:
        return 'ممتاز';
      default:
        return 'اختر تقييمك بالنجوم';
    }
  }
  switch (rating) {
    case 1:
      return 'Poor';
    case 2:
      return 'Fair';
    case 3:
      return 'Good';
    case 4:
      return 'Very Good';
    case 5:
      return 'Excellent';
    default:
      return 'Select your rating';
  }
}

export function StarDisplay({
  rating,
  size = 'sm',
  lang = 'ar',
}: {
  rating: number;
  size?: 'xs' | 'sm' | 'md';
  lang?: Lang;
}) {
  const cls = size === 'xs' ? 'w-3.5 h-3.5' : size === 'md' ? 'w-5 h-5' : 'w-4 h-4';
  const rounded = Math.round(rating);
  return (
    <span
      className="inline-flex items-center gap-0.5"
      aria-label={lang === 'ar' ? `${rating} من 5 نجوم` : `${rating} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`${cls} ${
            star <= rounded ? 'fill-[#F59E0B] text-[#F59E0B]' : 'fill-transparent text-neutral-300'
          }`}
          strokeWidth={1.6}
        />
      ))}
    </span>
  );
}

export function ProductReviewsSection({
  productSlug,
  productName,
  supportsVoice = true,
  onSummaryChange,
}: ProductReviewsSectionProps) {
  const { lang } = useStore();
  const isAr = lang === 'ar';

  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [averageRating, setAverageRating] = useState(0);
  const [totalReviews, setTotalReviews] = useState(0);
  const [breakdown, setBreakdown] = useState<Record<1 | 2 | 3 | 4 | 5, number>>(EMPTY_BREAKDOWN);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Modal & form state
  const [modalOpen, setModalOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [avatarId, setAvatarId] = useState<ReviewAvatarId | ''>('');
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submitLockRef = useRef(false);
  const submissionKeyRef = useRef<string>(createSubmissionKey());

  const fetchReviews = useCallback(async () => {
    setLoadError('');
    try {
      const res = await apiFetch(`/api/store/products/${encodeURIComponent(productSlug)}/reviews`);
      if (!res.ok) {
        throw new Error('Failed to load reviews.');
      }
      const data = (await res.json()) as ProductReviewsResponse;
      const list = Array.isArray(data.reviews) ? data.reviews : [];
      const avg = Number(data.averageRating || 0);
      const total = Number(data.totalReviews || list.length);
      setReviews(list);
      setAverageRating(avg);
      setTotalReviews(total);
      setBreakdown(data.breakdown || EMPTY_BREAKDOWN);
      onSummaryChange?.({ averageRating: avg, totalReviews: total });
    } catch {
      setLoadError(
        isAr ? 'تعذر تحميل التقييمات حاليًا. حاول تحديث الصفحة.' : 'Unable to load reviews right now. Please refresh.'
      );
    } finally {
      setLoading(false);
    }
  }, [productSlug, isAr, onSummaryChange]);

  useEffect(() => {
    setLoading(true);
    void fetchReviews();
  }, [fetchReviews]);

  // Refresh approved reviews when returning to the browser tab or after admin updates
  useEffect(() => {
    const onFocus = () => void fetchReviews();
    const onDbUpdated = () => void fetchReviews();
    window.addEventListener('focus', onFocus);
    window.addEventListener('bimmypo:db-updated', onDbUpdated);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('bimmypo:db-updated', onDbUpdated);
    };
  }, [fetchReviews]);

  useEffect(() => {
    if (!modalOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        setModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [modalOpen, submitting]);

  const openModal = () => {
    setCustomerName('');
    setAvatarId('');
    setRating(0);
    setHoverRating(0);
    setMessage('');
    setFormError('');
    setSubmitted(false);
    submitLockRef.current = false;
    submissionKeyRef.current = createSubmissionKey();
    setModalOpen(true);
  };

  const closeModal = () => {
    if (submitting) return;
    setModalOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;

    const trimmedName = customerName.trim();
    const trimmedMessage = message.trim();

    if (trimmedName.length < 2) {
      setFormError(isAr ? 'يرجى إدخال اسمك الكامل (حرفين على الأقل).' : 'Please enter your name (at least 2 characters).');
      return;
    }
    if (!avatarId) {
      setFormError(isAr ? 'يرجى اختيار شخصية أفاتار لتمثيل تقييمك.' : 'Please select an avatar character to represent your review.');
      return;
    }
    if (rating < 1 || rating > 5) {
      setFormError(isAr ? 'يرجى اختيار التقييم من 1 إلى 5 نجوم.' : 'Please select a star rating between 1 and 5.');
      return;
    }
    if (trimmedMessage.length < 5) {
      setFormError(isAr ? 'يرجى كتابة تجربتك مع المنتج (5 أحرف على الأقل).' : 'Please share a brief review (at least 5 characters).');
      return;
    }

    setFormError('');
    setSubmitting(true);
    submitLockRef.current = true;

    try {
      const res = await apiFetch(`/api/store/products/${encodeURIComponent(productSlug)}/reviews`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Idempotency-Key': submissionKeyRef.current,
        },
        body: JSON.stringify({
          customer_name: trimmedName,
          avatar_id: avatarId,
          rating,
          message: trimmedMessage,
          idempotency_key: submissionKeyRef.current,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || (isAr ? 'تعذر إرسال التقييم. حاول مرة أخرى.' : 'Unable to submit review. Please try again.'));
      }
      setSubmitted(true);
      setCustomerName('');
      setAvatarId('');
      setRating(0);
      setHoverRating(0);
      setMessage('');
    } catch (err) {
      setFormError(
        translateServerError(
          err instanceof Error
            ? err.message
            : isAr
            ? 'حدث خطأ أثناء إرسال التقييم. يرجى المحاولة مرة أخرى.'
            : 'Something went wrong while submitting your review. Please try again.',
          lang
        )
      );
      submitLockRef.current = false;
    } finally {
      setSubmitting(false);
    }
  };

  const activeStarPreview = hoverRating || rating;

  return (
    <section id="product-reviews" className="mt-16 pt-12 border-t border-neutral-200 scroll-mt-24">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 pb-8 border-b border-neutral-200">
        <div className="space-y-2">
          <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-neutral-400">
            {isAr ? 'آراء عملائنا' : 'CUSTOMER REVIEWS'}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-normal text-[#111111]">
            {isAr ? 'التقييمات والآراء' : 'Reviews & Ratings'}
          </h2>
        </div>

        <button
          type="button"
          onClick={openModal}
          className={`min-h-[44px] px-6 py-2.5 rounded-none bg-[#111111] hover:bg-[var(--brand-accent)] text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer self-start sm:self-auto ${
            isAr ? 'text-xs font-semibold' : 'text-[11px] uppercase tracking-[0.16em] font-medium'
          }`}
        >
          <PenLine className="w-3.5 h-3.5 shrink-0" strokeWidth={1.7} />
          <span>{isAr ? 'أضف تقييمك' : 'Write a Review'}</span>
        </button>
      </div>

      {/* Summary + Breakdown Grid */}
      <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 pt-8 items-start">
        {/* Left: Aggregate Rating Overview */}
        <div className="lg:col-span-4 bg-[#F4F5F7] border border-black/[0.06] p-6 space-y-5">
          <div className="flex items-center gap-4">
            <div className="tabular-nums">
              <span className="font-editorial text-4xl sm:text-5xl font-medium text-[#111111] leading-none">
                {totalReviews > 0 ? averageRating.toFixed(1) : '0.0'}
              </span>
              <span className="text-xs text-neutral-400 ms-1">/ 5</span>
            </div>
            <div className="space-y-1.5">
              <StarDisplay rating={averageRating} size="md" lang={lang} />
              <p className="text-xs text-neutral-500 tabular-nums">
                {totalReviews > 0
                  ? isAr
                    ? `بناءً على ${totalReviews} ${totalReviews === 1 ? 'تقييم معتمد' : 'تقييمات معتمدة'}`
                    : `Based on ${totalReviews} ${totalReviews === 1 ? 'review' : 'reviews'}`
                  : isAr
                  ? 'لا توجد تقييمات معتمدة بعد'
                  : 'No reviews yet'}
              </p>
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-black/[0.06]">
            {([5, 4, 3, 2, 1] as const).map((star) => {
              const count = breakdown[star] || 0;
              const pct = totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;
              return (
                <div key={star} className="flex items-center gap-2.5 text-xs tabular-nums">
                  <span className="w-10 text-neutral-600 font-medium inline-flex items-center gap-1 shrink-0">
                    <span>{star}</span>
                    <Star className="w-3 h-3 fill-[#F59E0B] text-[#F59E0B]" />
                  </span>
                  <div className="flex-1 h-1.5 bg-neutral-200 overflow-hidden">
                    <div
                      className="h-full bg-[#111111] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-7 text-end text-neutral-500 shrink-0">{count}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Approved Reviews List */}
        <div className="lg:col-span-8">
          {loading ? (
            <div className="space-y-4 animate-pulse">
              {[1, 2].map((i) => (
                <div key={i} className="p-6 border border-neutral-200 space-y-3">
                  <div className="h-4 w-36 bg-neutral-200" />
                  <div className="h-3 w-24 bg-neutral-100" />
                  <div className="h-12 w-full bg-neutral-100" />
                </div>
              ))}
            </div>
          ) : loadError ? (
            <div className="p-6 border border-neutral-200 bg-white text-center space-y-3">
              <p className="text-sm text-neutral-600">{loadError}</p>
              <button
                type="button"
                onClick={() => void fetchReviews()}
                className="px-5 py-2 border border-[#111111] text-xs font-medium text-[#111111] hover:bg-[#111111] hover:text-white transition-colors cursor-pointer"
              >
                {isAr ? 'إعادة المحاولة' : 'Try Again'}
              </button>
            </div>
          ) : reviews.length === 0 ? (
            <div className="p-10 sm:p-12 border border-dashed border-neutral-300 bg-[#FAFAFA] text-center space-y-3">
              <div className="w-11 h-11 mx-auto border border-neutral-200 bg-white flex items-center justify-center text-neutral-400">
                <Star className="w-5 h-5" strokeWidth={1.4} />
              </div>
              <p className="text-sm sm:text-base font-medium text-[#111111]">
                {isAr ? 'كن أول من يشارك تجربته مع هذا المنتج.' : 'Be the first to share your experience.'}
              </p>
              <p className="text-xs text-neutral-500 max-w-md mx-auto">
                {isAr
                  ? 'رأيك يساعد العملاء الآخرين على اختيار القطعة المناسبة بثقة.'
                  : 'Your honest feedback helps other collectors choose with confidence.'}
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={openModal}
                  className="min-h-[40px] px-5 py-2 rounded-none border border-[#111111] bg-white text-[#111111] hover:bg-[#111111] hover:text-white text-xs font-medium transition-colors cursor-pointer"
                >
                  {isAr ? 'اكتب أول تقييم' : 'Write a Review'}
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-neutral-200 border-y border-neutral-200 bg-white">
              {reviews.map((rev) => (
                <article key={rev.id} className="py-6 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3.5">
                      <ReviewAvatar avatarId={rev.avatar_id} alt={rev.customer_name} size="md" />
                      <div>
                        <p className="text-sm font-semibold text-[#111111] leading-snug">{rev.customer_name}</p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <StarDisplay rating={rev.rating} size="xs" lang={lang} />
                          <span className="text-[11px] font-mono text-neutral-500 tabular-nums">
                            {rev.rating}.0 / 5
                          </span>
                        </div>
                      </div>
                    </div>
                    <time className="text-[11px] text-neutral-400 tabular-nums">
                      {formatReviewDate(rev.created_at, isAr)}
                    </time>
                  </div>
                  <p className="text-sm text-neutral-700 leading-relaxed whitespace-pre-line ps-0 sm:ps-[58px]">
                    {rev.message}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Write a Review Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
          onClick={closeModal}
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-modal-title"
        >
          <div
            className="w-full max-w-lg max-h-[92dvh] overflow-y-auto bg-white border border-neutral-200 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-neutral-200 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-neutral-400">
                  {isAr ? 'شاركنا رأيك' : 'PRODUCT REVIEW'}
                </p>
                <h3 id="review-modal-title" className="font-display text-lg sm:text-xl font-semibold text-[#111111] mt-0.5 truncate">
                  {submitted
                    ? isAr
                      ? 'تم استلام تقييمك'
                      : 'Review Submitted'
                    : isAr
                    ? 'أضف تقييمك'
                    : 'Write a Review'}
                </h3>
                <p className="text-xs text-neutral-500 mt-0.5 truncate">{productName}</p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={submitting}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="w-11 h-11 border border-neutral-200 flex items-center justify-center text-neutral-500 hover:text-[#111111] hover:border-[#111111] transition-colors cursor-pointer shrink-0 disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {submitted ? (
              /* Warm Confirmation State */
              <div className="p-7 sm:p-8 text-center space-y-5">
                <div className="w-14 h-14 mx-auto bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
                  <CheckCircle2 className="w-7 h-7" strokeWidth={1.8} />
                </div>
                <div className="space-y-2.5 max-w-md mx-auto">
                  <h4 className="font-display text-lg font-semibold text-[#111111]">
                    {isAr
                      ? 'شكرًا لمشاركتك تجربتك معنا!'
                      : 'Thank you for sharing your experience!'}
                  </h4>
                  <p className="text-sm text-neutral-600 leading-relaxed">
                    {isAr
                      ? 'تم استلام تقييمك بنجاح وهو الآن قيد المراجعة والاعتماد، وسيظهر للجميع على صفحة المنتج فور الموافقة عليه. نُقدّر رأيك كثيرًا.'
                      : 'Your review has been successfully submitted and is now awaiting approval. We appreciate your feedback.'}
                  </p>
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className={`min-h-[44px] px-8 py-2.5 rounded-none bg-[#111111] hover:bg-[var(--brand-accent)] text-white transition-colors cursor-pointer ${
                      isAr ? 'text-xs font-semibold' : 'text-[11px] uppercase tracking-[0.16em] font-medium'
                    }`}
                  >
                    {isAr ? 'حسنًا' : 'Done'}
                  </button>
                </div>
              </div>
            ) : (
              /* Exactly FOUR required fields: Customer Name, Avatar Selection, Star Rating, Review Message */
              <form onSubmit={handleSubmit} className="p-4 sm:p-6 pb-safe-lg space-y-5" noValidate>
                {/* Field 1: Customer Name */}
                <div className="space-y-1.5">
                  <label htmlFor="review-customer-name" className="block text-xs font-semibold text-[#111111]">
                    {isAr ? 'الاسم' : 'Customer Name'} <span className="text-[#EC4858]">*</span>
                  </label>
                  <input
                    id="review-customer-name"
                    type="text"
                    required
                    maxLength={80}
                    value={customerName}
                    onChange={(e) => {
                      setCustomerName(e.target.value);
                      if (formError) setFormError('');
                    }}
                    placeholder={isAr ? 'اكتب اسمك كما تحب أن يظهر' : 'Enter your name'}
                    className="w-full min-h-[46px] px-3.5 rounded-none border border-neutral-300 bg-white text-base sm:text-sm text-[#111111] placeholder:text-neutral-400 focus:outline-none focus:border-[#111111] transition-colors"
                  />
                </div>

                {/* Field 2: Avatar Selection (10 Illustrated Cartoon Characters, Nameless) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="block text-xs font-semibold text-[#111111]">
                      {isAr ? 'اختر صورة رمزية' : 'Choose Your Avatar'} <span className="text-[#EC4858]">*</span>
                    </span>
                    <span className="text-[11px] text-neutral-500">
                      {avatarId
                        ? isAr
                          ? 'تم الاختيار'
                          : 'Selected'
                        : isAr
                        ? 'اختر الشكل المناسب لك'
                        : 'Pick one style'}
                    </span>
                  </div>
                  <div
                    role="radiogroup"
                    aria-label={isAr ? 'اختر صورة رمزية' : 'Choose your avatar'}
                    className="grid grid-cols-5 gap-1.5 sm:gap-3 p-2.5 sm:p-3.5 border border-neutral-200 bg-[#FAFAFA]"
                  >
                    {REVIEW_AVATARS.map((av, idx) => {
                      const selected = avatarId === av.id;
                      const accessibleLabel = isAr ? `صورة رمزية ${idx + 1}` : `Avatar option ${idx + 1}`;
                      return (
                        <button
                          key={av.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          aria-label={accessibleLabel}
                          onClick={() => {
                            setAvatarId(av.id);
                            if (formError) setFormError('');
                          }}
                          className="group flex items-center justify-center py-0.5 focus:outline-none cursor-pointer"
                        >
                          <span
                            className={`relative rounded-full p-0.5 transition-all duration-150 ${
                              selected
                                ? 'ring-2 ring-[#111111] ring-offset-2 ring-offset-[#FAFAFA] scale-105'
                                : 'opacity-85 hover:opacity-100 hover:scale-105'
                            }`}
                          >
                            <ReviewAvatar avatarId={av.id} alt={accessibleLabel} size="lg" className="w-11 h-11 sm:w-14 sm:h-14" />
                            {selected && (
                              <span className="absolute -bottom-0.5 -end-0.5 w-5 h-5 rounded-full bg-[#111111] text-white flex items-center justify-center ring-2 ring-white">
                                <Check className="w-3 h-3" strokeWidth={2.8} />
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Field 2: Interactive 5-Star Selector */}
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-[#111111]">
                    {isAr ? 'التقييم' : 'Star Rating'} <span className="text-[#EC4858]">*</span>
                  </span>
                  <div className="flex flex-col min-[400px]:flex-row min-[400px]:items-center justify-between gap-2.5 p-3 sm:p-3.5 border border-neutral-200 bg-[#FAFAFA]">
                    <div
                      className="flex items-center gap-1"
                      role="radiogroup"
                      aria-label={isAr ? 'اختر عدد النجوم' : 'Select star rating'}
                      onMouseLeave={() => setHoverRating(0)}
                    >
                      {[1, 2, 3, 4, 5].map((star) => {
                        const active = star <= activeStarPreview;
                        return (
                          <button
                            key={star}
                            type="button"
                            role="radio"
                            aria-checked={rating === star}
                            aria-label={
                              isAr
                                ? `${star} ${star === 1 ? 'نجمة' : 'نجوم'}`
                                : `${star} ${star === 1 ? 'star' : 'stars'}`
                            }
                            onMouseEnter={() => setHoverRating(star)}
                            onFocus={() => setHoverRating(star)}
                            onBlur={() => setHoverRating(0)}
                            onClick={() => {
                              setRating(star);
                              if (formError) setFormError('');
                            }}
                            className="p-1.5 transition-transform duration-150 hover:scale-110 focus:outline-none cursor-pointer"
                          >
                            <Star
                              className={`w-7 h-7 transition-colors ${
                                active
                                  ? 'fill-[#F59E0B] text-[#F59E0B]'
                                  : 'fill-white text-neutral-300 hover:text-neutral-400'
                              }`}
                              strokeWidth={1.6}
                            />
                          </button>
                        );
                      })}
                    </div>
                    <span className="text-xs font-medium text-neutral-600 tabular-nums">
                      {activeStarPreview > 0
                        ? `${activeStarPreview}/5 — ${getRatingDescriptor(activeStarPreview, isAr)}`
                        : getRatingDescriptor(0, isAr)}
                    </span>
                  </div>
                </div>

                {/* Field 3: Review Message */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="review-message" className="block text-xs font-semibold text-[#111111]">
                      {isAr ? 'رسالة التقييم' : 'Review Message'} <span className="text-[#EC4858]">*</span>
                    </label>
                    <span className="text-[11px] font-mono text-neutral-400 tabular-nums">
                      {message.trim().length}/1500
                    </span>
                  </div>
                  <textarea
                    id="review-message"
                    required
                    rows={4}
                    maxLength={1500}
                    value={message}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      if (formError) setFormError('');
                    }}
                    placeholder={
                      isAr
                        ? supportsVoice
                          ? 'شاركنا رأيك في الخامة، التفاصيل، الصوت، وتجربة التوصيل...'
                          : 'شاركنا رأيك في الخامة، التفاصيل، التشطيب، وتجربة التوصيل...'
                        : 'Tell others about the craftsmanship, details, and your overall experience...'
                    }
                    className="w-full p-3.5 rounded-none border border-neutral-300 bg-white text-base sm:text-sm text-[#111111] placeholder:text-neutral-400 focus:outline-none focus:border-[#111111] transition-colors resize-none"
                  />
                </div>

                {formError && (
                  <div
                    role="alert"
                    className="p-3 bg-red-50 border border-red-200 text-xs font-medium text-red-700"
                  >
                    {formError}
                  </div>
                )}

                <div className="pt-1 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={submitting}
                    className="min-h-[44px] px-5 py-2.5 rounded-none border border-neutral-300 bg-white text-xs font-medium text-neutral-700 hover:border-[#111111] hover:text-[#111111] transition-colors cursor-pointer disabled:opacity-40"
                  >
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className={`min-h-[44px] px-7 py-2.5 rounded-none bg-[#111111] hover:bg-[var(--brand-accent)] text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 ${
                      isAr ? 'text-xs font-semibold' : 'text-[11px] uppercase tracking-[0.16em] font-medium'
                    }`}
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>
                      {submitting
                        ? isAr
                          ? 'جارٍ الإرسال...'
                          : 'Submitting...'
                        : isAr
                        ? 'إرسال التقييم'
                        : 'Submit Review'}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
