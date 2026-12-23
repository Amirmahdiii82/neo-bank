'use client';

import { useState } from 'react';
import { toPersianDigits } from '../lib/persian';
import { CheckIcon, EyeIcon, EyeOffIcon } from './icons';

type DashboardTab = 'home' | 'transfer' | 'card' | 'profile';

interface TransactionItem {
  id: string;
  title: string;
  category: string;
  time: string;
  amount: string;
  type: 'credit' | 'debit';
}

const SAMPLE_TRANSACTIONS: readonly TransactionItem[] = [
  {
    id: 'tx-1',
    title: 'واریز حقوق ماهانه',
    category: 'واریز پایا',
    time: 'امروز · ۱۴:۲۰',
    amount: '+ ۴۸,۵۰۰,۰۰۰',
    type: 'credit',
  },
  {
    id: 'tx-2',
    title: 'سوپرمارکت آنلاین',
    category: 'خرید اینترنتی',
    time: 'امروز · ۱۱:۰۵',
    amount: '- ۱,۲۴۰,۰۰۰',
    type: 'debit',
  },
  {
    id: 'tx-3',
    title: 'انتقال وجه به سارا محمدی',
    category: 'کارت به کارت',
    time: 'دیروز · ۱۹:۴۲',
    amount: '- ۳,۵۰۰,۰۰۰',
    type: 'debit',
  },
  {
    id: 'tx-4',
    title: 'سود باکس پس‌انداز',
    category: 'سود روزشمار',
    time: '۲ روز پیش · ۰۸:۰۰',
    amount: '+ ۶۲۰,۰۰۰',
    type: 'credit',
  },
] as const;

interface BankDashboardProps {
  onStartOnboarding: () => void;
}

export function BankDashboard({ onStartOnboarding }: BankDashboardProps) {
  const [tab, setTab] = useState<DashboardTab>('home');
  const [hideBalance, setHideBalance] = useState(false);
  const [cardFrozen, setCardFrozen] = useState(false);
  const [copiedCard, setCopiedCard] = useState(false);

  const handleCopyCard = () => {
    void navigator.clipboard?.writeText('6219861940281942');
    setCopiedCard(true);
    window.setTimeout(() => setCopiedCard(false), 1800);
  };

  return (
    <div className="dash-root">
      {tab === 'home' && (
        <div className="dash-body">
          <div className="dash-balance-card">
            <div className="dash-balance-top">
              <span className="dash-balance-label">موجودی کل حساب نئوبانک</span>
              <button
                type="button"
                className="dash-eye-btn"
                onClick={() => setHideBalance((prev) => !prev)}
                aria-label={hideBalance ? 'نمایش موجودی' : 'مخفی کردن موجودی'}
              >
                {hideBalance ? (
                  <EyeOffIcon width={17} height={17} />
                ) : (
                  <EyeIcon width={17} height={17} />
                )}
              </button>
            </div>
            <div className="dash-balance-amount">
              {hideBalance ? '••••••••' : `${toPersianDigits('64,380,000')} تومان`}
            </div>
            <div className="dash-iban" dir="ltr">
              IR42 0560 6118 2800 5120 4028 01
            </div>
          </div>

          <div className="dash-quick-grid">
            <button type="button" className="dash-quick-btn" onClick={() => setTab('transfer')}>
              <span className="dash-quick-icon">⇄</span>
              <span>انتقال وجه</span>
            </button>
            <button type="button" className="dash-quick-btn" onClick={() => setTab('card')}>
              <span className="dash-quick-icon">💳</span>
              <span>مدیریت کارت</span>
            </button>
            <button type="button" className="dash-quick-btn" onClick={onStartOnboarding}>
              <span className="dash-quick-icon">🪪</span>
              <span>مراحل KYC</span>
            </button>
            <button type="button" className="dash-quick-btn" onClick={() => setTab('profile')}>
              <span className="dash-quick-icon">👤</span>
              <span>پروفایل</span>
            </button>
          </div>

          <div className="dash-section-head">
            <h3>تراکنش‌های اخیر</h3>
            <span className="dash-pill">نمایش دمو</span>
          </div>

          <ul className="dash-tx-list">
            {SAMPLE_TRANSACTIONS.map((tx) => (
              <li key={tx.id} className="dash-tx-item">
                <div>
                  <strong>{tx.title}</strong>
                  <span>
                    {tx.category} · {tx.time}
                  </span>
                </div>
                <strong className={tx.type === 'credit' ? 'tx-credit' : 'tx-debit'} dir="ltr">
                  {tx.amount}
                </strong>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === 'transfer' && (
        <div className="dash-body">
          <div className="step-heading">
            <h2>انتقال وجه هوشمند</h2>
            <p>انتقال آنی نئو به نئو، کارت به کارت، پایا و ساتنا بدون کارمزد اضافه.</p>
          </div>
          <div className="field-group">
            <label htmlFor="demo-dest">شماره کارت یا شبا مقصد</label>
            <input
              id="demo-dest"
              type="text"
              dir="ltr"
              className="input"
              placeholder="6219 - 8619 - .... - ...."
            />
          </div>
          <div className="field-group">
            <label htmlFor="demo-amount">مبلغ (تومان)</label>
            <input
              id="demo-amount"
              type="text"
              dir="ltr"
              className="input"
              placeholder="1,000,000"
            />
          </div>
          <div className="kyc-prompt-card">
            <p className="kyc-statement">
              این بخش پیش‌نمایش UI فضای اصلی اپ است؛ سرویس‌های فعلی بک‌اند روی ماژول ثبت‌نام و KYC
              متمرکز هستند.
            </p>
          </div>
        </div>
      )}

      {tab === 'card' && (
        <div className="dash-body">
          <div className="step-heading">
            <h2>کارت بانکی نئوبانک</h2>
            <p>مدیریت آنی وضعیت کارت، رمز پویا و کپی شماره کارت.</p>
          </div>

          <div className={cardFrozen ? 'welcome-hero card-frozen' : 'welcome-hero'}>
            <div className="hero-card-visual">
              <div className="hero-card-chip" />
              <div className="hero-card-brand">NEO BANK {cardFrozen ? '· مسدود موقت' : ''}</div>
              <div className="hero-card-number" dir="ltr">
                ۶۲۱۹ · ۸۶۱۹ · ۴۰۲۸ · ۱۹۴۲
              </div>
              <div className="hero-card-footer">
                <span>امیرمهدی</span>
                <span dir="ltr">۰۹ / ۰۸</span>
              </div>
            </div>
          </div>

          <div className="btn-row">
            <button type="button" className="btn btn-primary" onClick={handleCopyCard}>
              {copiedCard ? (
                <>
                  <CheckIcon width={18} height={18} />
                  شماره کارت کپی شد
                </>
              ) : (
                'کپی شماره کارت'
              )}
            </button>
            <button
              type="button"
              className={cardFrozen ? 'btn btn-secondary' : 'btn btn-danger'}
              onClick={() => setCardFrozen((prev) => !prev)}
            >
              {cardFrozen ? 'فعال‌سازی مجدد کارت' : 'مسدودسازی موقت کارت'}
            </button>
          </div>
        </div>
      )}

      {tab === 'profile' && (
        <div className="dash-body">
          <div className="step-heading">
            <h2>حساب کاربری</h2>
            <p>وضعیت احراز هویت و دسترسی سریع به فرایند ثبت‌نام زنده.</p>
          </div>

          <div className="sheet-items">
            <div className="sheet-item">
              <strong>وضعیت حساب</strong>
              <span className="tx-credit">فعال (پیش‌نمایش)</span>
            </div>
            <div className="sheet-item">
              <strong>سطح احراز هویت</strong>
              <span>تایید کامل + ویدیویی</span>
            </div>
            <div className="sheet-item">
              <strong>بک‌اند متصل</strong>
              <span dir="ltr">127.0.0.1:3001</span>
            </div>
          </div>

          <div className="step-actions">
            <button type="button" className="btn btn-primary" onClick={onStartOnboarding}>
              رفتن به فرایند افتتاح حساب واقعی (E01–E13)
            </button>
          </div>
        </div>
      )}

      <nav className="dash-nav" aria-label="منوی اصلی اپلیکیشن">
        <button
          type="button"
          className={tab === 'home' ? 'dash-nav-btn active' : 'dash-nav-btn'}
          onClick={() => setTab('home')}
        >
          خانه
        </button>
        <button
          type="button"
          className={tab === 'transfer' ? 'dash-nav-btn active' : 'dash-nav-btn'}
          onClick={() => setTab('transfer')}
        >
          انتقال
        </button>
        <button
          type="button"
          className={tab === 'card' ? 'dash-nav-btn active' : 'dash-nav-btn'}
          onClick={() => setTab('card')}
        >
          کارت
        </button>
        <button
          type="button"
          className={tab === 'profile' ? 'dash-nav-btn active' : 'dash-nav-btn'}
          onClick={() => setTab('profile')}
        >
          پروفایل
        </button>
      </nav>
    </div>
  );
}
