# User Data Backend Setup Guide

This guide details how to set up the **separate, dedicated backend** that securely manages all sensitive user information (profiles and order history). This process is now much simpler and less error-prone.

## ⚠️ Mandatory Setup Steps

### 1. Create and Structure the User Data Google Sheet

This sheet will be used **exclusively for user data** and must be separate from your main content sheet.

1.  Go to [sheets.google.com/create](https://sheets.google.com/create).
2.  Rename the sheet to **"A Big Engine - User DB"**.
3.  Get the Sheet ID from its URL. The ID is the long string of characters between `/d/` and `/edit`.
4.  Create seven tabs at the bottom and set up their headers exactly as described below. **The first row of each sheet must contain these headers.**

---

#### **Tab 1: `Users`**

This sheet stores individual user profiles with car data in separate columns.

*   **Sheet Name:** `Users`
*   **Headers (copy and paste this entire line into the first row):**
    ```
    mobile,firstName,lastName,carNumber,car_brand,car_model,car_version,car_tag,car_fuel_type,car_year_range,car_front_tyres_spec,car_front_tyres_width,car_front_tyres_profile,car_front_tyres_radius,car_rear_tyres_spec,car_rear_tyres_width,car_rear_tyres_profile,car_rear_tyres_radius,addresses
    ```

---

#### **Tab 2: `Orders`**

This sheet logs every item for every order, now including the car details at the time of purchase.

*   **Sheet Name:** `Orders`
*   **Headers (copy and paste this entire line into the first row):**
    ```
    orderId,userId,userName,orderDate,totalAmount,paymentMethod,status,shippingAddress,serviceTypes,itemName,itemThumbnailSrc,itemQuantity,bookingDate,bookingTime,itemPrice,itemAddons,carAtOrder_brand,carAtOrder_model,carAtOrder_version,carAtOrder_tag
    ```

---

#### **Tab 3: `Reviews`**

This sheet stores all user-submitted reviews.

*   **Sheet Name:** `Reviews`
*   **Headers (copy and paste into the first row):**
    ```
    reviewId,serviceId,userId,userName,rating,comment,timestamp
    ```

---

#### **Tab 4: `Hubs`**

This sheet stores every service outlet/hub — its location, per-segment service radius, slot timings, per-slot capacity, minimum booking-window, and distance-based convenience fee. One row per hub.

*   **Sheet Name:** `Hubs`
*   **Headers (copy and paste this entire line into the first row):**
    ```
    hubId,name,lat,lon,isActive,radiusKm_carWash,radiusKm_carCare,radiusKm_tyreReplacement,timeSlots,capacityPerSlot,minBookingWindowHours,freeRadiusKm_carWash,freeRadiusKm_carCare,freeRadiusKm_tyreReplacement,chargePerKm
    ```
*   Notes:
    *   `timeSlots` holds a JSON array string, e.g. `["09:00 AM","10:00 AM","11:00 AM","12:00 PM","01:00 PM","02:00 PM","03:00 PM","04:00 PM","05:00 PM","06:00 PM"]` — this is managed by the admin panel, you don't need to hand-edit it.
    *   `capacityPerSlot` of `0` or blank means "no capacity limit enforced yet" for that hub.
    *   `chargePerKm` of `0` or blank means "no distance-based convenience fee" for that hub - existing hubs stay at ₹0 until an admin explicitly sets a rate in the admin panel. When set, the customer is charged `chargePerKm` for every km their location is beyond `freeRadiusKm_carWash`/`freeRadiusKm_carCare`/`freeRadiusKm_tyreReplacement` (whichever applies to the service they're booking) - within that free radius, the fee is ₹0.
    *   To preserve existing behavior while rolling this out, seed one row for your current Krishnanagar location before adding the two new outlets (the admin panel will give you the exact values to enter).
    *   `radiusKm_tyreReplacement`/`freeRadiusKm_tyreReplacement`: added when Tyre Replacement was switched from flat pincode-based delivery pricing to this same per-hub radius/distance-fee system. **`saveHub` only writes into columns that already exist in this sheet's header row — it does not create new columns on its own.** If your live sheet predates these two columns, add them to the existing header row by hand before using the admin panel's new "Tyre Replacement Radius" / "Free Radius - Tyre Replacement" fields, or they'll appear to save but the values will be silently dropped.

---

#### **Tab 5: `SlotBlocks`**

This sheet stores admin-created slot blackouts, scoped per hub. A block never affects other hubs.

*   **Sheet Name:** `SlotBlocks`
*   **Headers (copy and paste this entire line into the first row):**
    ```
    blockId,hubId,type,date,daysOfWeek,time,reason
    ```
*   Notes:
    *   `type` is either `date` (a one-off blackout — uses the `date` column, e.g. `2026-07-10`) or `recurring` (repeats weekly — uses the `daysOfWeek` column, a JSON array of weekday numbers `0`-`6`, Sun=0).
    *   Managed entirely through the admin panel's "Blocked Slots" card.

---

#### **Tab 6: `Coupons`**

This sheet stores every discount coupon, including which hub(s) it's restricted to (if any). This replaces the old browser-localStorage-only coupon system, so coupons now work consistently across every admin device and customer.

*   **Sheet Name:** `Coupons`
*   **Headers (copy and paste this entire line into the first row):**
    ```
    code,type,value,minOrder,maxDiscount,expiryDate,isActive,hubIds
    ```
*   Notes:
    *   `code` is the unique key (case-insensitive) - saving a coupon with an existing code updates it in place rather than creating a duplicate.
    *   `type` is `percentage` or `fixed`.
    *   `hubIds` holds a JSON array string of hub IDs this coupon is restricted to, e.g. `["hub_1783334000673"]`. An **empty array `[]`** means the coupon works at every hub - this is the default. Managed entirely through the admin panel's "Coupons" card.

---

#### **Tab 7: `AddonAvailability`**

This sheet controls which hub(s) each "Boost Your Service" add-on (shown in the cart) is available at. The add-on catalog itself (name, price, icon) lives in code (`lib/addonProducts.js`) - this sheet only stores the hub restriction for each one, keyed by the add-on's id.

*   **Sheet Name:** `AddonAvailability`
*   **Headers (copy and paste this entire line into the first row):**
    ```
    id,hubIds
    ```
*   Notes:
    *   `id` matches one of the fixed add-on ids from `lib/addonProducts.js` (e.g. `addon-trim-restoration`, `addon-headlight-restoration`, `addon-chrome-polish`, `addon-bug-tar-remover`, `addon-odor-blast`, `addon-ac-cleaning`, `addon-windscreen-repellent`).
    *   `hubIds` holds a JSON array string of hub IDs this add-on is restricted to, same convention as the `Coupons` tab. An **empty array `[]`** (or simply no row for that id) means the add-on shows at every hub - this is the default.
    *   You don't need to pre-populate this sheet - rows are created automatically the first time an admin edits an add-on's availability in the admin panel's "Boost Add-ons" card. Leave it empty (just the header row) to start with every add-on visible everywhere.

---

### Adding `hubId` to the existing `Orders` tab

The `Orders` sheet (from Tab 2 above) needs one more header added to its existing header row so bookings can be tied to a hub and slot-capacity can be enforced:

*   Add a new column header `hubId` anywhere in the `Orders` sheet's first row (after the existing headers is simplest).

**Important - set `bookingDate`, `bookingTime`, and `hubId` columns to Plain Text format.** Google Sheets auto-detects strings that look like dates/times (e.g. `"09:00 AM"`) and silently converts them to its own internal date/time value, which then reads back garbled (e.g. `1899-12-30T07:38:50.000Z` instead of `"09:00 AM"`) - breaking slot matching and capacity counts. The backend code now forces these columns to plain text on every save, but if you've already placed test bookings before this fix, select the full `bookingDate`, `bookingTime`, and `hubId` columns and set **Format > Number > Plain text** once to be safe. Any *existing* rows saved before this fix may have unrecoverable garbled `bookingTime` values - that's fine for test data, just be aware of it.

---

### 2. Get Your MSG91 Auth Key

The backend requires your MSG91 **Auth Key** to securely verify OTP tokens from the login widget.

1.  Log in to your [MSG91 Dashboard](https://msg91.com/dashboard).
2.  In the left-hand navigation menu, go to the **API** section.
3.  On the API page, you will see your **Auth Key**. Copy this key.

You should now have the following 2 values:
1.  `SPREADSHEET_ID` (from your Google Sheet)
2.  `MSG91_AUTH_KEY` (from your MSG91 dashboard)

### 3. Deploy the Google Apps Script

1.  Go to [script.google.com/create](https://script.google.com/create).
2.  Give your project a name, like "A Big Engine - User Backend".
3.  **Delete any existing code** in the editor.
4.  Paste the **entire contents** of the user backend code from `Code-user-data-backend.md`.
5.  Go to **Project Settings** (⚙️ icon on the left) > **Script Properties**.
6.  Click **Add script property** and add the 2 credentials you collected above:
    *   Property Name: `SPREADSHEET_ID`, Value: (Your User DB Sheet ID)
    *   Property Name: `MSG91_AUTH_KEY`, Value: (Your MSG91 Auth Key)
7.  Click **Deploy** > **New deployment**.
8.  Select type **Web app**.
9.  For "Who has access", select **Anyone**.
10. Click **Deploy**.
11. Authorize the permissions when prompted.
12. Copy the resulting **Web app URL**. This is your **User Data Backend URL**.

**If you already have this script deployed (existing site):** open your existing Apps Script project instead of creating a new one, replace all the code with the updated contents of `Code-user-data-backend.md`, then go to **Deploy > Manage deployments**, select the existing active deployment, click the pencil/edit icon, and choose **Version: New version** before clicking **Deploy**. This keeps your existing Web app URL working (no need to update `config.js`) while picking up the new hub/slot code.

### 4. Final Configuration in Admin Panel

1.  Open the website and navigate to the **Admin Panel** via the footer link.
2.  In the "User Data Backend Configuration" card, paste the **Web app URL** you just copied.
3.  Click **Test**. You should see a success message.
4.  Click **Save**.
5.  In the "MSG91 Login Widget Configuration" card, enter your **Widget ID** and **Token Auth** from your MSG91 dashboard.
6.  Click **Save**.

The MSG91 authentication system is now fully configured and should work as expected.