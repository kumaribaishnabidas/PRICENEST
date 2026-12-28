import { test, expect } from '@playwright/test';

const product = {
  id:'product-1',name:'Field Notebook',brand:'North Paper',category:'Stationery',
  description:'A durable ruled notebook.',
  variants:[{id:'variant-1',listings:[{id:'listing-1',retailer:{name:'Verified Books'},observations:[{amount:'100',currency:'INR',shippingAmount:'10',observedAt:'2026-12-28T10:00:00.000Z'}]}]}]
};

test('sign in, search the catalogue and save a product to a wishlist', async ({ page }) => {
  await page.route('**/api/v1/products?*', route => route.fulfill({json:[product]}));
  await page.route('**/api/v1/auth/login', route => route.fulfill({json:{accessToken:'test-access',refreshToken:'test-refresh',user:{id:'user-1',fullName:'Test Shopper',email:'shopper@example.test'}}}));
  await page.route('**/api/v1/products/me/wishlists', async route => {
    if (route.request().method()==='POST') return route.fulfill({json:{id:'wishlist-1',name:'Saved products'}});
    return route.fulfill({json:[]});
  });
  let saved = false;
  await page.route('**/api/v1/products/me/wishlists/wishlist-1/items', route => { saved=true; return route.fulfill({json:{id:'item-1',wishlistId:'wishlist-1',variantId:'variant-1'}}); });
  await page.goto('/');
  await page.getByLabel('Email address').fill('shopper@example.test');
  await page.getByLabel('Password').fill('correct-test-password');
  await page.getByRole('button',{name:'Sign in'}).click();
  await expect(page.getByRole('heading',{name:'Explore products'})).toBeVisible();
  await expect(page.getByText('Field Notebook')).toBeVisible();
  await expect(page.getByText('₹110.00')).toBeVisible();
  await page.getByRole('button',{name:'Save to wishlist'}).click();
  await expect(page.getByText('Product saved to your wishlist.')).toBeVisible();
  expect(saved).toBe(true);
  await page.getByRole('navigation').getByRole('link',{name:'FAQ'}).click();
  await expect(page.getByRole('heading',{name:'Frequently asked questions'})).toBeVisible();
  await page.goto('/terms');
  await expect(page.getByRole('heading',{name:'Terms of service'})).toBeVisible();
});

test('unknown routes render the custom not-found page', async ({ page }) => {
  await page.goto('/route-that-does-not-exist');
  await expect(page.getByText('This page is not available.')).toBeVisible();
});

test('account workspace loads wishlists, alerts and notification delivery', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('pricenest-session', JSON.stringify({accessToken:'test-access',refreshToken:'test-refresh',user:{fullName:'Test Shopper',email:'shopper@example.test'}})));
  await page.route('**/api/v1/products/me/wishlists', route => route.fulfill({json:[{id:'wishlist-1',name:'Saved products',items:[{id:'item-1',variantId:'variant-1',addedAt:'2026-12-28T10:00:00.000Z'}]}]}));
  await page.route('**/api/v1/products/me/price-alerts', route => route.fulfill({json:[{id:'alert-1',productVariantId:'variant-1',targetAmount:'90',currency:'INR',status:'ACTIVE',createdAt:'2026-12-28T10:00:00.000Z'}]}));
  await page.route('**/api/v1/products/me/notifications', route => route.fulfill({json:[{id:'notice-1',priceAlertId:'alert-1',status:'PENDING',attempts:0,createdAt:'2026-12-28T10:00:00.000Z'}]}));
  await page.goto('/account');
  await expect(page.getByRole('heading',{name:'Your saved products.'})).toBeVisible();
  await expect(page.getByText('Saved products')).toBeVisible();
  await expect(page.getByText('INR 90')).toBeVisible();
  await expect(page.getByText('PENDING')).toBeVisible();
});
