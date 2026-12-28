# Price comparison interpretation

The variant comparison endpoint returns the latest observation for each verified listing belonging to an active retailer. Results are grouped by currency and sorted by delivered total within each currency group.

Delivered total is the observed item amount plus known shipping. When shipping is unknown, the total is only the item subtotal; the interface labels shipping as unknown so users can account for that limitation. Offers observed more than 24 hours ago are marked as older than the freshness threshold.

The product detail page highlights the first offer in each currency group as the lowest recorded total. This is a ranking of the latest stored observations, not a guarantee of current checkout price or stock. Users should verify the retailer listing before purchasing. Comparisons never combine different product variants or currencies.
