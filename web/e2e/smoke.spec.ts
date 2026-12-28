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
  await expect(page.getByText('Saved products',{exact:true})).toBeVisible();
  await expect(page.getByText('INR 90')).toBeVisible();
  await expect(page.getByText('PENDING')).toBeVisible();
});

test('product detail compares verified offers and displays price history', async ({ page }) => {
  await page.route('**/api/v1/products/product-1', route => route.fulfill({json:{...product,variants:[{id:'variant-1',sku:'NB-01',listings:[{id:'listing-1',productUrl:'https://retailer.example.test/item',titleAtSource:'Field Notebook',retailer:{id:'retailer-1',name:'Verified Books'},observations:[{id:'obs-1',amount:'100',currency:'INR',shippingAmount:'10',observedAt:'2026-12-28T10:00:00.000Z'}]}]}]}}));
  await page.route('**/api/v1/products/variants/variant-1/compare', route => route.fulfill({json:{variant:{id:'variant-1',sku:'NB-01'},listingsWithoutObservations:0,currencyGroups:[{currency:'INR',offers:[{listingId:'listing-1',retailer:{name:'Verified Books'},productUrl:'https://retailer.example.test/item',currency:'INR',amount:'100',shippingAmount:'10',totalAmount:'110',observedAt:'2026-12-28T10:00:00.000Z',ageMinutes:15,isFresh:true}]}]}}));
  await page.route('**/api/v1/products/listings/listing-1/history?*', route => route.fulfill({json:[{id:'obs-1',amount:'100',currency:'INR',shippingAmount:'10',observedAt:'2026-12-28T10:00:00.000Z'}]}));
  await page.goto('/products/product-1');
  await expect(page.getByRole('heading',{name:'Field Notebook'})).toBeVisible();
  await expect(page.getByRole('cell',{name:'Verified Books'})).toBeVisible();
  await expect(page.getByText('₹110.00')).toBeVisible();
  await expect(page.getByRole('heading',{name:'Price history'})).toBeVisible();
});

test('catalogue filters by category and sorts by retailer coverage', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('pricenest-session', JSON.stringify({accessToken:'test-access',refreshToken:'test-refresh',user:{fullName:'Test Shopper',email:'shopper@example.test'}})));
  const catalogue = [
    {...product,category:'Stationery',variants:[{id:'variant-1',listings:[{id:'listing-1',retailer:{name:'One Retailer'},observations:[{amount:'100',currency:'INR',observedAt:'2026-12-28T10:00:00.000Z'}]}]}]},
    {id:'product-2',name:'Archive Notebook',brand:'North Paper',category:'Stationery',description:'A second notebook.',variants:[{id:'variant-2',listings:[
      {id:'listing-2',retailer:{name:'Retailer Two'},observations:[{amount:'120',currency:'INR',observedAt:'2026-12-28T10:00:00.000Z'}]},
      {id:'listing-3',retailer:{name:'Retailer Three'},observations:[{amount:'125',currency:'INR',observedAt:'2026-12-28T10:00:00.000Z'}]}
    ]}]},
    {id:'product-3',name:'Desk Lamp',brand:'North Light',category:'Lighting',description:'A desk lamp.',variants:[]}
  ];
  await page.route('**/api/v1/products?*', route => route.fulfill({json:catalogue}));
  await page.route('**/api/v1/products/me/wishlists', route => route.fulfill({json:[{id:'wishlist-1',name:'Saved products'}]}));
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'Explore products'})).toBeVisible();
  await page.getByLabel('Sort products').selectOption('OFFERS');
  const cards = page.locator('.product h3 a');
  await expect(cards.nth(0)).toHaveText('Archive Notebook');
  await page.getByLabel('Filter by category').selectOption('Stationery');
  await expect(cards).toHaveCount(2);
  await expect(page.getByRole('link',{name:'Desk Lamp'})).toHaveCount(0);
  await page.getByLabel('Sort products').selectOption('NAME');
  await expect(cards.nth(0)).toHaveText('Archive Notebook');
});
