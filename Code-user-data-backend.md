# User Data Backend - Google Apps Script

This file contains the complete code for your **User Data Backend**. This code is provided in a Markdown file for easy copying, as some environments do not properly support `.gs` files.

**Instructions:**

1.  Go to [script.google.com/create](https://script.google.com/create) to start a new Google Apps Script project.
2.  Delete any existing code in the `Code.gs` file.
3.  Copy the entire code block below and paste it into the editor.
4.  Follow the rest of the setup instructions in the `README-user-data-backend.md` file to configure and deploy the script.

```javascript
// --- CONFIGURATION ---
const SCRIPT_PROPERTIES = PropertiesService.getScriptProperties();
const SPREADSHEET_ID = SCRIPT_PROPERTIES.getProperty('SPREADSHEET_ID');
const USER_SHEET_NAME = 'Users';
const ORDER_SHEET_NAME = 'Orders';

const MSG91_AUTH_KEY = SCRIPT_PROPERTIES.getProperty('MSG91_AUTH_KEY');

/**
 * Normalizes a mobile number to its last 10 digits by removing all non-digit characters.
 * @param {string | number} mobile The mobile number to normalize.
 * @returns {string} The normalized 10-digit mobile number.
 */
function normalizeMobile(mobile) {
  if (!mobile) return "";
  // Remove all non-digit characters (like '+', ' ', '-') and then get the last 10 digits.
  return String(mobile).replace(/\D/g, '').slice(-10);
}

/**
 * Normalizes a bookingDate cell to a 'yyyy-MM-dd' string. Google Sheets sometimes
 * auto-converts date-like strings to real Date cells, which getValues() then returns
 * as JS Date objects instead of the original 'YYYY-MM-DD' string the client sent.
 */
function normalizeDateString(value) {
  if (value instanceof Date) {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return String(value || '').trim();
}

function doGet(e) {
  try {
    const action = String(e.parameter.action || '').trim();
    let data;

    if (action === 'getUserData') {
      const mobile = e.parameter.mobile;
      data = getUserData(mobile);
    } else if (action === 'getAllData') {
      data = getAllData();
    } else if (action === 'getReviews') {
      data = getReviews();
    } else if (action === 'getHubs') {
      data = getHubs();
    } else if (action === 'getSlotBlocks') {
      data = getSlotBlocks();
    } else if (action === 'getBookingCounts') {
      data = getBookingCounts(e.parameter.hubId, e.parameter.date);
    } else if (action === 'getCoupons') {
      data = getCoupons();
    } else if (action === 'getAddonAvailability') {
      data = getAddonAvailability();
    } else {
      const message = 'Invalid action parameter. Received: "' + action + '". Full parameters: ' + JSON.stringify(e.parameter);
      return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: message })).setMimeType(ContentService.MimeType.JSON);
    }
    
    return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: error.message, stack: error.stack })).setMimeType(ContentService.MimeType.JSON);
  }
}

function saveEnquiry(enquiryData) {
  const { name, mobile, car, address, service } = enquiryData;

  if (!name || !mobile) {
    throw new Error("Cannot save enquiry without name and mobile number.");
  }
  
  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = spreadsheet.getSheetByName('Enquiries');
  
  const EXPECTED_HEADERS = ['timestamp', 'name', 'mobile', 'car', 'address', 'service'];

  if (!sheet) {
    sheet = spreadsheet.insertSheet('Enquiries');
    sheet.appendRow(EXPECTED_HEADERS);
  }
  
  const newRow = [
    new Date().toISOString(),
    name,
    mobile,
    car,
    address,
    service
  ];

  sheet.appendRow(newRow);
  
  return { message: 'Enquiry saved successfully.' };
}

function doPost(e) {
  try {
    const requestData = JSON.parse(e.postData.contents);
    const action = requestData.action;
    const payload = requestData.payload;
    let result;

    if (action === 'saveUserData') {
      result = saveUserData(payload);
    } else if (action === 'saveOrders') {
      result = saveOrders(payload);
    } else if (action === 'saveReview') {
      result = saveReview(payload);
    } else if (action === 'updateOrderStatus') {
      result = updateOrderStatus(payload);
    } else if (action === 'saveEnquiry') {
      result = saveEnquiry(payload);
    } else if (action === 'saveHub') {
      result = saveHub(payload);
    } else if (action === 'deleteHub') {
      result = deleteHub(payload);
    } else if (action === 'saveSlotBlock') {
      result = saveSlotBlock(payload);
    } else if (action === 'deleteSlotBlock') {
      result = deleteSlotBlock(payload);
    } else if (action === 'saveCoupon') {
      result = saveCoupon(payload);
    } else if (action === 'deleteCoupon') {
      result = deleteCoupon(payload);
    } else if (action === 'saveAddonAvailability') {
      result = saveAddonAvailability(payload);
    } else {
       return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: 'Invalid action' })).setMimeType(ContentService.MimeType.JSON);
    }

    return ContentService.createTextOutput(JSON.stringify({ status: 'success', ...result })).setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: error.message, stack: error.stack })).setMimeType(ContentService.MimeType.JSON);
  }
}

// --- Data Fetching & Parsing ---

function getSheetDataAsObjects(sheet) {
    if (!sheet) return [];
    const data = sheet.getDataRange().getValues();
    if (data.length < 2) return [];
    const headers = data.shift();
    return data.map(row => {
        const obj = {};
        headers.forEach((header, i) => {
            obj[header] = row[i];
        });
        return obj;
    });
}

function parseOrder(order) {
    if (!order) return null;
    // Check for non-empty string before parsing
    if (order.itemsJson && typeof order.itemsJson === 'string' && order.itemsJson.trim() !== '') {
        try {
            order.items = JSON.parse(order.itemsJson);
        } catch (e) {
            console.error("Failed to parse itemsJson for order " + order.orderId);
            order.items = [];
        }
    } else {
        order.items = []; // Ensure items is an array even if json is missing/empty
    }
    delete order.itemsJson;
    return order;
}

function parseReview(review) {
    if (review) {
        review.rating = parseInt(review.rating, 10) || 0;
    }
    return review;
}

function parseHub(hub) {
    if (!hub) return null;
    if (hub.timeSlots && typeof hub.timeSlots === 'string' && hub.timeSlots.trim().startsWith('[')) {
        try { hub.timeSlots = JSON.parse(hub.timeSlots); } catch (e) { hub.timeSlots = []; }
    } else if (!Array.isArray(hub.timeSlots)) {
        hub.timeSlots = [];
    }
    hub.lat = parseFloat(hub.lat) || 0;
    hub.lon = parseFloat(hub.lon) || 0;
    hub.radiusKm_carWash = parseFloat(hub.radiusKm_carWash) || 0;
    hub.radiusKm_carCare = parseFloat(hub.radiusKm_carCare) || 0;
    hub.radiusKm_tyreReplacement = parseFloat(hub.radiusKm_tyreReplacement) || 0;
    hub.capacityPerSlot = parseInt(hub.capacityPerSlot, 10) || 0;
    hub.minBookingWindowHours = parseFloat(hub.minBookingWindowHours) || 0;
    hub.freeRadiusKm_carWash = parseFloat(hub.freeRadiusKm_carWash) || 0;
    hub.freeRadiusKm_carCare = parseFloat(hub.freeRadiusKm_carCare) || 0;
    hub.freeRadiusKm_tyreReplacement = parseFloat(hub.freeRadiusKm_tyreReplacement) || 0;
    hub.chargePerKm = parseFloat(hub.chargePerKm) || 0;
    hub.isActive = (hub.isActive === true || String(hub.isActive).toLowerCase() === 'true' || hub.isActive === 1);
    return hub;
}

function parseSlotBlock(block) {
    if (!block) return null;
    if (block.daysOfWeek && typeof block.daysOfWeek === 'string' && block.daysOfWeek.trim().startsWith('[')) {
        try { block.daysOfWeek = JSON.parse(block.daysOfWeek); } catch (e) { block.daysOfWeek = []; }
    } else if (!Array.isArray(block.daysOfWeek)) {
        block.daysOfWeek = [];
    }
    return block;
}

function parseCoupon(coupon) {
    if (!coupon) return null;
    if (coupon.hubIds && typeof coupon.hubIds === 'string' && coupon.hubIds.trim().startsWith('[')) {
        try { coupon.hubIds = JSON.parse(coupon.hubIds); } catch (e) { coupon.hubIds = []; }
    } else if (!Array.isArray(coupon.hubIds)) {
        coupon.hubIds = [];
    }
    coupon.value = parseFloat(coupon.value) || 0;
    coupon.minOrder = parseFloat(coupon.minOrder) || 0;
    coupon.maxDiscount = coupon.maxDiscount === '' || coupon.maxDiscount === undefined || coupon.maxDiscount === null ? null : parseFloat(coupon.maxDiscount);
    coupon.isActive = (coupon.isActive === true || String(coupon.isActive).toLowerCase() === 'true' || coupon.isActive === 1);
    return coupon;
}

function parseAddonAvailability(entry) {
    if (!entry) return null;
    if (entry.hubIds && typeof entry.hubIds === 'string' && entry.hubIds.trim().startsWith('[')) {
        try { entry.hubIds = JSON.parse(entry.hubIds); } catch (e) { entry.hubIds = []; }
    } else if (!Array.isArray(entry.hubIds)) {
        entry.hubIds = [];
    }
    return entry;
}


function getUserData(mobile) {
  const usersSheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(USER_SHEET_NAME);
  const ordersSheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(ORDER_SHEET_NAME);
  
  const searchMobile10Digit = normalizeMobile(mobile);

  if (!searchMobile10Digit || searchMobile10Digit.length !== 10) {
    return { status: 'error', message: 'Invalid mobile number for lookup.' };
  }

  const users = getSheetDataAsObjects(usersSheet);
  
  const userProfile = users.find(u => {
    const sheetMobile10Digit = normalizeMobile(u.mobile);
    return sheetMobile10Digit === searchMobile10Digit;
  });

  if (!userProfile) {
    return { status: 'notFound', message: 'User not found.' };
  }
  
  // --- NEW ADDRESS LOGIC ---
  if (userProfile.addresses && typeof userProfile.addresses === 'string' && userProfile.addresses.trim().startsWith('[')) {
      try {
          userProfile.addresses = JSON.parse(userProfile.addresses);
      } catch (e) {
          userProfile.addresses = []; // Default to empty array on parse error
      }
  } else {
      userProfile.addresses = [];
  }

  // Backward compatibility: If no addresses array, create one from old fields
  if (userProfile.addresses.length === 0 && (userProfile.street || userProfile.city || userProfile.pincode)) {
      userProfile.addresses.push({
          id: 'addr_' + Date.now(),
          name: 'Default Address',
          street: userProfile.street || '',
          city: userProfile.city || '',
          pincode: userProfile.pincode || '',
          lat: null,
          lon: null
      });
  }
  
  // Delete old flat fields before sending to client
  delete userProfile.street;
  delete userProfile.city;
  delete userProfile.pincode;
  // --- END ADDRESS LOGIC ---

  // --- RECONSTRUCTION LOGIC for Car Data ---
  if (userProfile.car_brand) {
    userProfile.selectedVariant = {
      brand: userProfile.car_brand,
      model: userProfile.car_model,
      name: userProfile.car_version,
      tag: userProfile.car_tag,
      fuel_type: userProfile.car_fuel_type,
      year_range: userProfile.car_year_range,
      front_tyres: {
        full_spec: userProfile.car_front_tyres_spec,
        width: userProfile.car_front_tyres_width,
        profile: userProfile.car_front_tyres_profile,
        radius: userProfile.car_front_tyres_radius,
      },
      rear_tyres: {
        full_spec: userProfile.car_rear_tyres_spec,
        width: userProfile.car_rear_tyres_width,
        profile: userProfile.car_rear_tyres_profile,
        radius: userProfile.car_rear_tyres_radius,
      },
    };
    userProfile.carBrandModel = (userProfile.car_brand + ' ' + userProfile.car_model).trim();
  } else {
    userProfile.selectedVariant = null;
    userProfile.carBrandModel = '';
  }
  
  const carFieldsToDelete = [
    'car_brand', 'car_model', 'car_version', 'car_tag', 'car_fuel_type', 'car_year_range',
    'car_front_tyres_spec', 'car_front_tyres_width', 'car_front_tyres_profile', 'car_front_tyres_radius',
    'car_rear_tyres_spec', 'car_rear_tyres_width', 'car_rear_tyres_profile', 'car_rear_tyres_radius'
  ];
  carFieldsToDelete.forEach(field => delete userProfile[field]);
  // --- END RECONSTRUCTION ---
  
  const allOrders = getSheetDataAsObjects(ordersSheet);
  const userOrders = allOrders
    .filter(o => normalizeMobile(o.userId) === searchMobile10Digit)
    .map(parseOrder);
    
  return { status: 'success', profile: userProfile, orders: userOrders };
}


function getAllData() {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const usersSheet = spreadsheet.getSheetByName(USER_SHEET_NAME);
    const ordersSheet = spreadsheet.getSheetByName(ORDER_SHEET_NAME);
    const reviewsSheet = spreadsheet.getSheetByName('Reviews');
    
    const usersData = getSheetDataAsObjects(usersSheet);
    
    // Process each user to reconstruct their car data, just like in getUserData
    const users = usersData.map(userProfile => {
        if (userProfile.car_brand) {
            userProfile.selectedVariant = {
                brand: userProfile.car_brand,
                model: userProfile.car_model,
                name: userProfile.car_version,
                tag: userProfile.car_tag,
                fuel_type: userProfile.car_fuel_type,
                year_range: userProfile.car_year_range,
                front_tyres: { 
                    full_spec: userProfile.car_front_tyres_spec, 
                    width: userProfile.car_front_tyres_width, 
                    profile: userProfile.car_front_tyres_profile, 
                    radius: userProfile.car_front_tyres_radius 
                },
                rear_tyres: { 
                    full_spec: userProfile.car_rear_tyres_spec, 
                    width: userProfile.car_rear_tyres_width, 
                    profile: userProfile.car_rear_tyres_profile, 
                    radius: userProfile.car_rear_tyres_radius 
                }
            };
            userProfile.carBrandModel = (userProfile.car_brand + ' ' + userProfile.car_model).trim();
        } else {
            userProfile.selectedVariant = null;
            userProfile.carBrandModel = '';
        }

        const carFieldsToDelete = [
            'car_brand', 'car_model', 'car_version', 'car_tag', 'car_fuel_type', 'car_year_range',
            'car_front_tyres_spec', 'car_front_tyres_width', 'car_front_tyres_profile', 'car_front_tyres_radius',
            'car_rear_tyres_spec', 'car_rear_tyres_width', 'car_rear_tyres_profile', 'car_rear_tyres_radius'
        ];
        carFieldsToDelete.forEach(field => delete userProfile[field]);
        return userProfile;
    });

    const orders = getSheetDataAsObjects(ordersSheet).map(parseOrder);
    const reviews = reviewsSheet ? getSheetDataAsObjects(reviewsSheet).map(parseReview) : [];
    
    return { status: 'success', users: users, orders: orders, reviews: reviews };
}

function getReviews() {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const reviewsSheet = spreadsheet.getSheetByName('Reviews');
    const reviews = reviewsSheet ? getSheetDataAsObjects(reviewsSheet).map(parseReview) : [];
    return { status: 'success', reviews: reviews };
}

function getHubs() {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const hubsSheet = spreadsheet.getSheetByName('Hubs');
    const hubs = hubsSheet ? getSheetDataAsObjects(hubsSheet).map(parseHub) : [];
    return { status: 'success', hubs: hubs };
}

function getSlotBlocks() {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const blocksSheet = spreadsheet.getSheetByName('SlotBlocks');
    const slotBlocks = blocksSheet ? getSheetDataAsObjects(blocksSheet).map(parseSlotBlock) : [];
    return { status: 'success', slotBlocks: slotBlocks };
}

function getCoupons() {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const couponsSheet = spreadsheet.getSheetByName('Coupons');
    const coupons = couponsSheet ? getSheetDataAsObjects(couponsSheet).map(parseCoupon) : [];
    return { status: 'success', coupons: coupons };
}

function getAddonAvailability() {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sheet = spreadsheet.getSheetByName('AddonAvailability');
    const addonAvailability = sheet ? getSheetDataAsObjects(sheet).map(parseAddonAvailability) : [];
    return { status: 'success', addonAvailability: addonAvailability };
}

/**
 * Returns booked-count per time string for a given hub+date, e.g. { "09:00 AM": 2, "12:00 PM": 5 }.
 * Cancelled orders don't count against capacity.
 */
function getBookingCounts(hubId, date) {
    if (!hubId || !date) {
        return { status: 'error', message: 'hubId and date are required.' };
    }
    const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(ORDER_SHEET_NAME);
    const orders = getSheetDataAsObjects(sheet);
    const targetDate = normalizeDateString(date);

    const counts = {};
    orders.forEach(order => {
        if (String(order.hubId) !== String(hubId)) return;
        if (normalizeDateString(order.bookingDate) !== targetDate) return;
        const status = String(order.status || '').toLowerCase();
        if (status === 'cancelled') return;
        const time = order.bookingTime;
        if (!time) return;
        counts[time] = (counts[time] || 0) + 1;
    });

    return { status: 'success', counts: counts };
}

// --- Data Saving Functions ---

function saveUserData(userData) {
  if (!userData || !userData.mobile) {
    throw new Error("Cannot save user data without a mobile number.");
  }

  // --- NEW ADDRESS LOGIC ---
  if (userData.addresses && Array.isArray(userData.addresses)) {
      // Stringify the array to store as JSON in the sheet.
      userData.addresses = JSON.stringify(userData.addresses);
  } else {
      // Ensure the field is a valid empty JSON array if nothing is provided.
      userData.addresses = '[]';
  }
  // Clear old flat fields to prioritize the new structured `addresses` field.
  userData.street = '';
  userData.city = '';
  userData.pincode = '';
  // --- END ADDRESS LOGIC ---

  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(USER_SHEET_NAME);
  const dataWithHeaders = sheet.getDataRange().getValues();
  const headers = dataWithHeaders.shift();
  const data = dataWithHeaders;
  
  const mobileHeaderIndex = headers.indexOf('mobile');
  if (mobileHeaderIndex === -1) {
    throw new Error("'mobile' column not found in Users sheet. Check sheet headers.");
  }

  const newRow = headers.map(header => {
    const value = userData[header];
    return value !== undefined && value !== null ? value : "";
  });
  
  const mobileToSave10Digit = normalizeMobile(userData.mobile);
  const existingRowIndex = data.findIndex(row => {
    const sheetMobile10Digit = normalizeMobile(row[mobileHeaderIndex]);
    return sheetMobile10Digit === mobileToSave10Digit;
  });

  if (existingRowIndex > -1) {
    sheet.getRange(existingRowIndex + 2, 1, 1, newRow.length).setValues([newRow]);
    return { message: 'User profile updated successfully.' };
  } else {
    sheet.appendRow(newRow);
    return { message: 'New user profile created successfully.' };
  }
}

function saveOrders(orders) {
  if (!orders || !Array.isArray(orders) || orders.length === 0) {
    return { message: 'No orders to save.' };
  }

  // A slot-capacity race window exists here: two customers could both read "slot has room"
  // and both write, exceeding capacity. A script lock + a server-side re-count (not just the
  // client-side check) makes this the actual source of truth.
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(ORDER_SHEET_NAME);
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];

    // Sheets silently reinterprets strings that look like dates/times (e.g. "09:00 AM")
    // as its own internal Date/Time serial values on write, which then come back garbled
    // (e.g. "1899-12-30T07:38:50.000Z" instead of "09:00 AM"). Forcing these columns to
    // plain-text format stops that reinterpretation so slot matching/capacity counting
    // actually works against the exact string the client sent.
    ['bookingDate', 'bookingTime', 'hubId'].forEach(colName => {
      const colIndex = headers.indexOf(colName);
      if (colIndex > -1) {
        sheet.getRange(1, colIndex + 1, sheet.getMaxRows(), 1).setNumberFormat('@');
      }
    });

    const bookedItems = orders.filter(o => o.hubId && o.bookingDate && o.bookingTime);
    if (bookedItems.length > 0) {
      const hubsSheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName('Hubs');
      const hubs = hubsSheet ? getSheetDataAsObjects(hubsSheet) : [];
      const existingOrders = getSheetDataAsObjects(sheet);

      const newSlotCounts = {};
      bookedItems.forEach(item => {
        const key = item.hubId + '|' + normalizeDateString(item.bookingDate) + '|' + item.bookingTime;
        newSlotCounts[key] = (newSlotCounts[key] || 0) + 1;
      });

      Object.keys(newSlotCounts).forEach(key => {
        const parts = key.split('|');
        const hubId = parts[0], bookingDate = parts[1], bookingTime = parts[2];
        const hub = hubs.find(h => String(h.hubId) === String(hubId));
        const capacity = hub ? (parseInt(hub.capacityPerSlot, 10) || 0) : 0;
        if (!hub || capacity <= 0) return; // No capacity limit configured for this hub yet -> don't block.

        const existingCount = existingOrders.filter(o => {
          const status = String(o.status || '').toLowerCase();
          return String(o.hubId) === String(hubId)
            && normalizeDateString(o.bookingDate) === bookingDate
            && String(o.bookingTime) === bookingTime
            && status !== 'cancelled';
        }).length;

        if (existingCount + newSlotCounts[key] > capacity) {
          throw new Error('Sorry, the ' + bookingTime + ' slot on ' + bookingDate + ' just got fully booked. Please choose another slot.');
        }
      });
    }

    const rows = orders.map(orderItem => {
        return headers.map(header => {
            const value = orderItem[header];
            return value !== undefined && value !== null ? value : "";
        });
    });

    if (rows.length > 0) {
      sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, headers.length).setValues(rows);
    }

    return { message: 'Orders saved successfully.' };
  } finally {
    lock.releaseLock();
  }
}

function saveReview(reviewData) {
  const { reviewId, serviceId, userId, userName, rating, comment } = reviewData;

  if (!serviceId || !userId) {
    throw new Error("Cannot save review without serviceId and userId.");
  }
  
  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = spreadsheet.getSheetByName('Reviews');
  
  const EXPECTED_HEADERS = ['reviewId', 'serviceId', 'userId', 'userName', 'rating', 'comment', 'timestamp'];

  if (!sheet) {
    sheet = spreadsheet.insertSheet('Reviews');
    sheet.appendRow(EXPECTED_HEADERS);
  }
  
  const allData = sheet.getDataRange().getValues();
  const headers = allData.length > 0 ? allData[0] : [];
  const dataRows = allData.length > 1 ? allData.slice(1) : [];
  
  const reviewIdHeaderIndex = headers.indexOf('reviewId') > -1 ? headers.indexOf('reviewId') : EXPECTED_HEADERS.indexOf('reviewId');
  const userIdHeaderIndex = headers.indexOf('userId') > -1 ? headers.indexOf('userId') : EXPECTED_HEADERS.indexOf('userId');
  const serviceIdHeaderIndex = headers.indexOf('serviceId') > -1 ? headers.indexOf('serviceId') : EXPECTED_HEADERS.indexOf('serviceId');
  
  let existingRowIndex = -1;
  const payloadReviewId = reviewId ? String(reviewId).trim() : '';

  if (payloadReviewId) {
      existingRowIndex = dataRows.findIndex(row => row[reviewIdHeaderIndex] === payloadReviewId);
  } 
  if (existingRowIndex === -1) {
      existingRowIndex = dataRows.findIndex(row => row[userIdHeaderIndex] === userId && row[serviceIdHeaderIndex] === serviceId);
  }

  let finalReviewId = payloadReviewId;
  if (existingRowIndex > -1) {
    const sheetReviewId = String(dataRows[existingRowIndex][reviewIdHeaderIndex] || '').trim();
    if (sheetReviewId) {
      finalReviewId = sheetReviewId;
    }
  }

  if (!finalReviewId) {
    finalReviewId = 'review_' + Date.now();
  }

  const newRowData = {
    reviewId: finalReviewId,
    serviceId: serviceId,
    userId: userId,
    userName: userName,
    rating: rating,
    comment: comment,
    timestamp: new Date().toISOString()
  };

  const rowToWrite = EXPECTED_HEADERS.map(header => newRowData[header] || "");

  if (existingRowIndex > -1) {
    sheet.getRange(existingRowIndex + 2, 1, 1, rowToWrite.length).setValues([rowToWrite]);
    return { message: 'Review updated successfully.' };
  } else {
    sheet.appendRow(rowToWrite);
    return { message: 'Review saved successfully.' };
  }
}

function saveHub(hubData) {
  if (!hubData || !hubData.hubId) {
    throw new Error("Cannot save hub without a hubId.");
  }

  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName('Hubs');
  if (!sheet) {
    throw new Error("'Hubs' sheet not found. Please create it first (see README-user-data-backend.md).");
  }

  const dataToSave = Object.assign({}, hubData);
  dataToSave.timeSlots = JSON.stringify(Array.isArray(hubData.timeSlots) ? hubData.timeSlots : []);

  const dataWithHeaders = sheet.getDataRange().getValues();
  const headers = dataWithHeaders.shift();
  const data = dataWithHeaders;

  const hubIdHeaderIndex = headers.indexOf('hubId');
  if (hubIdHeaderIndex === -1) {
    throw new Error("'hubId' column not found in Hubs sheet. Check sheet headers.");
  }

  const newRow = headers.map(header => {
    const value = dataToSave[header];
    return value !== undefined && value !== null ? value : "";
  });

  const existingRowIndex = data.findIndex(row => String(row[hubIdHeaderIndex]) === String(hubData.hubId));

  if (existingRowIndex > -1) {
    sheet.getRange(existingRowIndex + 2, 1, 1, newRow.length).setValues([newRow]);
    return { message: 'Hub updated successfully.' };
  } else {
    sheet.appendRow(newRow);
    return { message: 'Hub created successfully.' };
  }
}

function deleteHub(payload) {
  const hubId = payload && payload.hubId;
  if (!hubId) {
    throw new Error("hubId is required to delete a hub.");
  }

  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName('Hubs');
  if (!sheet) {
    throw new Error("'Hubs' sheet not found.");
  }

  const dataWithHeaders = sheet.getDataRange().getValues();
  const headers = dataWithHeaders.shift();
  const hubIdHeaderIndex = headers.indexOf('hubId');
  const rowIndex = dataWithHeaders.findIndex(row => String(row[hubIdHeaderIndex]) === String(hubId));

  if (rowIndex > -1) {
    sheet.deleteRow(rowIndex + 2);
    return { message: 'Hub deleted successfully.' };
  } else {
    throw new Error('Hub with ID ' + hubId + ' not found.');
  }
}

function saveSlotBlock(blockData) {
  if (!blockData || !blockData.hubId || !blockData.type || !blockData.time) {
    throw new Error("hubId, type, and time are required to save a slot block.");
  }
  if (!blockData.blockId) {
    blockData.blockId = 'block_' + Date.now();
  }

  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheet = spreadsheet.getSheetByName('SlotBlocks');
  if (!sheet) {
    throw new Error("'SlotBlocks' sheet not found. Please create it first (see README-user-data-backend.md).");
  }

  const dataToSave = Object.assign({}, blockData);
  dataToSave.daysOfWeek = JSON.stringify(Array.isArray(blockData.daysOfWeek) ? blockData.daysOfWeek : []);

  const dataWithHeaders = sheet.getDataRange().getValues();
  const headers = dataWithHeaders.shift();
  const data = dataWithHeaders;

  const blockIdHeaderIndex = headers.indexOf('blockId');
  if (blockIdHeaderIndex === -1) {
    throw new Error("'blockId' column not found in SlotBlocks sheet. Check sheet headers.");
  }

  const newRow = headers.map(header => {
    const value = dataToSave[header];
    return value !== undefined && value !== null ? value : "";
  });

  const existingRowIndex = data.findIndex(row => String(row[blockIdHeaderIndex]) === String(blockData.blockId));

  if (existingRowIndex > -1) {
    sheet.getRange(existingRowIndex + 2, 1, 1, newRow.length).setValues([newRow]);
    return { message: 'Slot block updated successfully.', blockId: blockData.blockId };
  } else {
    sheet.appendRow(newRow);
    return { message: 'Slot block created successfully.', blockId: blockData.blockId };
  }
}

function deleteSlotBlock(payload) {
  const blockId = payload && payload.blockId;
  if (!blockId) {
    throw new Error("blockId is required to delete a slot block.");
  }

  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName('SlotBlocks');
  if (!sheet) {
    throw new Error("'SlotBlocks' sheet not found.");
  }

  const dataWithHeaders = sheet.getDataRange().getValues();
  const headers = dataWithHeaders.shift();
  const blockIdHeaderIndex = headers.indexOf('blockId');
  const rowIndex = dataWithHeaders.findIndex(row => String(row[blockIdHeaderIndex]) === String(blockId));

  if (rowIndex > -1) {
    sheet.deleteRow(rowIndex + 2);
    return { message: 'Slot block deleted successfully.' };
  } else {
    throw new Error('Slot block with ID ' + blockId + ' not found.');
  }
}

function saveCoupon(couponData) {
  if (!couponData || !couponData.code) {
    throw new Error("Cannot save coupon without a code.");
  }

  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName('Coupons');
  if (!sheet) {
    throw new Error("'Coupons' sheet not found. Please create it first (see README-user-data-backend.md).");
  }

  const normalizedCode = String(couponData.code).trim().toUpperCase();
  const dataToSave = Object.assign({}, couponData, { code: normalizedCode });
  dataToSave.hubIds = JSON.stringify(Array.isArray(couponData.hubIds) ? couponData.hubIds : []);

  const dataWithHeaders = sheet.getDataRange().getValues();
  const headers = dataWithHeaders.shift();
  const data = dataWithHeaders;

  const codeHeaderIndex = headers.indexOf('code');
  if (codeHeaderIndex === -1) {
    throw new Error("'code' column not found in Coupons sheet. Check sheet headers.");
  }

  const newRow = headers.map(header => {
    const value = dataToSave[header];
    return value !== undefined && value !== null ? value : "";
  });

  const existingRowIndex = data.findIndex(row => String(row[codeHeaderIndex]).toUpperCase() === normalizedCode);

  if (existingRowIndex > -1) {
    sheet.getRange(existingRowIndex + 2, 1, 1, newRow.length).setValues([newRow]);
    return { message: 'Coupon updated successfully.' };
  } else {
    sheet.appendRow(newRow);
    return { message: 'Coupon created successfully.' };
  }
}

function deleteCoupon(payload) {
  const code = payload && payload.code;
  if (!code) {
    throw new Error("code is required to delete a coupon.");
  }

  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName('Coupons');
  if (!sheet) {
    throw new Error("'Coupons' sheet not found.");
  }

  const dataWithHeaders = sheet.getDataRange().getValues();
  const headers = dataWithHeaders.shift();
  const codeHeaderIndex = headers.indexOf('code');
  const normalizedCode = String(code).trim().toUpperCase();
  const rowIndex = dataWithHeaders.findIndex(row => String(row[codeHeaderIndex]).toUpperCase() === normalizedCode);

  if (rowIndex > -1) {
    sheet.deleteRow(rowIndex + 2);
    return { message: 'Coupon deleted successfully.' };
  } else {
    throw new Error('Coupon with code ' + code + ' not found.');
  }
}

function saveAddonAvailability(data) {
  if (!data || !data.id) {
    throw new Error("Cannot save addon availability without an id.");
  }

  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName('AddonAvailability');
  if (!sheet) {
    throw new Error("'AddonAvailability' sheet not found. Please create it first (see README-user-data-backend.md).");
  }

  const dataToSave = Object.assign({}, data);
  dataToSave.hubIds = JSON.stringify(Array.isArray(data.hubIds) ? data.hubIds : []);

  const dataWithHeaders = sheet.getDataRange().getValues();
  const headers = dataWithHeaders.shift();
  const rows = dataWithHeaders;

  const idHeaderIndex = headers.indexOf('id');
  if (idHeaderIndex === -1) {
    throw new Error("'id' column not found in AddonAvailability sheet. Check sheet headers.");
  }

  const newRow = headers.map(header => {
    const value = dataToSave[header];
    return value !== undefined && value !== null ? value : "";
  });

  const existingRowIndex = rows.findIndex(row => String(row[idHeaderIndex]) === String(data.id));

  if (existingRowIndex > -1) {
    sheet.getRange(existingRowIndex + 2, 1, 1, newRow.length).setValues([newRow]);
    return { message: 'Addon availability updated successfully.' };
  } else {
    sheet.appendRow(newRow);
    return { message: 'Addon availability created successfully.' };
  }
}

function updateOrderStatus(payload) {
  const { orderId, status } = payload;
  if (!orderId || !status) {
    throw new Error("orderId and new status are required to update an order.");
  }

  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName('Orders');
  if (!sheet) {
    throw new Error("Orders sheet not found.");
  }
  
  const dataWithHeaders = sheet.getDataRange().getValues();
  const headers = dataWithHeaders.shift();
  const data = dataWithHeaders;
  
  const orderIdHeaderIndex = headers.indexOf('orderId');
  const statusHeaderIndex = headers.indexOf('status');

  if (orderIdHeaderIndex === -1 || statusHeaderIndex === -1) {
    throw new Error("'orderId' or 'status' column not found in Orders sheet.");
  }

  const rowIndexToUpdate = data.findIndex(row => row[orderIdHeaderIndex] == orderId);

  if (rowIndexToUpdate > -1) {
    const row = rowIndexToUpdate + 2;
    sheet.getRange(row, statusHeaderIndex + 1).setValue(status);
    return { message: 'Order status updated successfully.' };
  } else {
    throw new Error('Order with ID ' + orderId + ' not found.');
  }
}
```