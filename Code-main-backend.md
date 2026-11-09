# Main Content Backend - Google Apps Script

This file contains the complete code for your **Main Content Backend**. This code is provided in a Markdown file for easy copying, as some environments do not properly support `.gs` files.

**Instructions:**

1.  Go to [script.google.com/create](https://script.google.com/create) to start a new Google Apps Script project.
2.  Delete any existing code in the `Code.gs` file.
3.  Copy the entire code block below and paste it into the editor.
4.  Follow the rest of the setup instructions in the `README-main-backend.md` file to configure and deploy the script.

```javascript
// --- CONFIGURATION ---
const SCRIPT_PROPERTIES = PropertiesService.getScriptProperties();
const SPREADSHEET_ID = SCRIPT_PROPERTIES.getProperty('SPREADSHEET_ID');
const ACCOUNT_ID = SCRIPT_PROPERTIES.getProperty('ACCOUNT_ID');
const BUCKET_NAME = SCRIPT_PROPERTIES.getProperty('BUCKET_NAME');
const BUCKET_URL = SCRIPT_PROPERTIES.getProperty('BUCKET_URL');
const ACCESS_KEY_ID = SCRIPT_PROPERTIES.getProperty('ACCESS_KEY_ID');
const SECRET_ACCESS_KEY = SCRIPT_PROPERTIES.getProperty('SECRET_ACCESS_KEY');

function getSpreadsheet() {
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

/**
 * Sanitizes a string to be used as a valid Google Sheet name.
 * @param {string} name The original name.
 * @returns {string} The sanitized name.
 */
function sanitizeSheetName(name) {
  // Removes spaces and characters forbidden in sheet names.
  const sanitized = name.replace(/[\\/\\*\\?\\\[\\]:]/g, '').replace(/ /g, '');
  return sanitized.length > 100 ? sanitized.substring(0, 100) : sanitized;
}

function doGet(e) {
  try {
    const action = String(e.parameter.action || '').trim();
    let data;

    if (action === 'getHomepageData') {
      data = getHomepageData();
    } else if (action === 'getServicesByCategory') {
        const category = e.parameter.category;
        data = { services: getSheetData(sanitizeSheetName(category)) };
    } else if (action === 'getAllServices') {
        data = { services: getAllServicesFromSheets() };
    } else if (action === 'getCarData') {
      data = { carData: getCarDataFromSheet() };
    } else {
      const message = 'Invalid action parameter. Received: "' + action + '". Full parameters: ' + JSON.stringify(e.parameter);
      return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: message })).setMimeType(ContentService.MimeType.JSON);
    }
    
    return ContentService.createTextOutput(JSON.stringify({ status: 'success', ...data })).setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: error.message, stack: error.stack })).setMimeType(ContentService.MimeType.JSON);
  }
}

function doPost(e) {
  try {
    const requestData = JSON.parse(e.postData.contents);
    const action = requestData.action;
    const payload = requestData.payload;
    let result;

    if (action === 'saveContentData') {
      result = saveContentData(payload);
    } else if (action === 'uploadMedia') {
      result = uploadMedia(payload);
    } else {
       return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: 'Invalid action' })).setMimeType(ContentService.MimeType.JSON);
    }

    return ContentService.createTextOutput(JSON.stringify({ status: 'success', ...result })).setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: error.message, stack: error.stack })).setMimeType(ContentService.MimeType.JSON);
  }
}

// --- Data Fetching Functions ---

function getSheetData(sheetName) {
  try {
    const sheet = getSpreadsheet().getSheetByName(sheetName);
    if (!sheet) return [];
    const data = sheet.getDataRange().getValues();
    if (data.length < 2) return [];
    const headers = data.shift();
    
    // Expanded this list to match all fields treated as JSON on the client side.
    const jsonHeaders = [
      'imageUrls', 'features', 'specifications', 'tyreDetails', 'reviews',
      'galleryUrls', 'includedFeatures', 'comparisonTable', 'faqs', 'sizePricing', 'addons'
    ];

    return data.map(row => {
      const obj = {};
      headers.forEach((header, i) => {
        let value = row[i];

        if (jsonHeaders.includes(header) && typeof value === 'string' && value.trim()) {
          let cleanValue = value.trim();
          
          // Attempt to fix common JSON errors from Google Sheets, like extra wrapping quotes.
          if (cleanValue.startsWith('"') && cleanValue.endsWith('"')) {
              cleanValue = cleanValue.slice(1, -1).replace(/""/g, '"');
          }

          try {
            obj[header] = JSON.parse(cleanValue);
          } catch (e) {
            console.warn(`[Backend] Failed to parse JSON for header '${header}' in sheet '${sheetName}'. Value: "${value}". Attempting recovery.`);
            
            // Recovery logic specifically for fields expected to be URL arrays.
            if (header === 'galleryUrls' || header === 'imageUrls') {
              // This regex extracts all URL-like strings from the malformed value.
              const urls = cleanValue.match(/https?:\/\/[^\s",\[\]{}]+/g);
              obj[header] = urls || []; // Default to an empty array if no URLs found.
              if (urls) {
                console.log(`[Backend] Recovered URLs for '${header}': ${JSON.stringify(urls)}`);
              }
            } else {
              // For other JSON fields where structure is unknown, it's safer to pass the original string.
              console.log(`[Backend] Could not recover JSON for '${header}'. Passing original value.`);
              obj[header] = value; 
            }
          }
        } else {
          obj[header] = value;
        }
      });

      // Keep existing logic for multi-column image URLs and tyreDetails flattening
      if (sheetName === sanitizeSheetName('Tyre Replacement')) {
        const newImageUrls = [];
        for (let i = 1; i <= 20; i++) {
          const key = 'imageUrl_' + i;
          if (obj[key]) {
            newImageUrls.push(obj[key]);
            delete obj[key];
          }
        }
        if (newImageUrls.length > 0) {
          obj.imageUrls = newImageUrls;
        }
      }

      if (obj.tyreDetails && typeof obj.tyreDetails === 'object') {
        obj.tyre_brand = obj.tyreDetails.brand || '';
        obj.tyre_model = obj.tyreDetails.model || '';
        obj.tyre_width = obj.tyreDetails.width || '';
        obj.tyre_profile = obj.tyreDetails.profile || '';
        obj.tyre_radius = obj.tyreDetails.radius || '';
        obj.tyre_loadIndex = obj.tyreDetails.loadIndex || '';
        obj.tyre_speedRating = obj.tyreDetails.speedRating || '';
        delete obj.tyreDetails;
      }
      
      return obj;
    });
  } catch (e) {
    console.error("Error reading sheet " + sheetName + ": " + e.toString());
    return [];
  }
}

function getCarDataFromSheet() {
    try {
        const sheet = getSpreadsheet().getSheetByName('CarDatabase');
        if (!sheet) return [];
        const data = sheet.getDataRange().getValues();
        const headers = data.shift();
        
        const carData = {};

        data.forEach(row => {
            const rowData = {};
            headers.forEach((header, i) => {
                rowData[header] = row[i];
            });

            const { brand, logo, model, image, version, year_range, fuel_type, tag, front_tyres_spec, front_tyres_width, front_tyres_profile, front_tyres_radius, rear_tyres_spec, rear_tyres_width, rear_tyres_profile, rear_tyres_radius } = rowData;

            if (!carData[brand]) {
                carData[brand] = { name: brand, logo: logo, models: {} };
            }
            
            if (!carData[brand].models[model]) {
                carData[brand].models[model] = { image: image, variants: {} };
            } else {
                // If model exists but doesn't have an image, and this row provides one, update it.
                if (!carData[brand].models[model].image && image) {
                    carData[brand].models[model].image = image;
                }
            }

            carData[brand].models[model].variants[version] = {
                version: version,
                year_range: year_range,
                fuel_type: fuel_type,
                tag: tag,
                front_tyres: { full_spec: front_tyres_spec, width: front_tyres_width, profile: front_tyres_profile, radius: front_tyres_radius },
                rear_tyres: { full_spec: rear_tyres_spec, width: rear_tyres_width, profile: rear_tyres_profile, radius: rear_tyres_radius }
            };
        });

        return Object.values(carData);
    } catch (e) {
        console.error("Error processing car data: " + e.toString());
        return [];
    }
}
function getHomepageData() {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const allSheets = spreadsheet.getSheets();
    const findSheet = (name) => allSheets.find(s => s.getName().toLowerCase() === name.toLowerCase());
    
    const reelsSheet = findSheet('reels');
    const testimonialsSheet = findSheet('testimonials');
    const bannersSheet = findSheet('banners');
    
    const reels = reelsSheet ? getSheetData(reelsSheet.getName()) : [];
    const testimonials = testimonialsSheet ? getSheetData(testimonialsSheet.getName()) : [];
    const banners = bannersSheet ? getSheetData(bannersSheet.getName()) : [];

    return { reels, testimonials, banners };
}

function getAllServicesFromSheets() {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const allSheets = spreadsheet.getSheets();
    let services = [];
    
    const knownDataSheets = ['reels', 'testimonials', 'banners', 'cardatabase'];
    const ignoreSheets = ['services', 'content', 'sheet9', 'sheet13', 'dynamicpricing']; 

    // Process sheets as potential service sheets
    allSheets.forEach(sheet => {
        const sheetNameLower = sheet.getName().toLowerCase();
        if (knownDataSheets.includes(sheetNameLower) || ignoreSheets.includes(sheetNameLower)) {
            return;
        }
        try {
            const range = sheet.getRange(1, 1, 1, 1);
            const header = range.getValue();
            if (header && String(header).toLowerCase() === 'id') {
                const serviceData = getSheetData(sheet.getName());
                services = services.concat(serviceData);
            }
        } catch (e) {
            console.log("Could not process sheet '" + sheet.getName() + "'. Skipping. Error: " + e.message);
        }
    });
    return services;
}


// --- Data Saving Functions ---
function saveDataToSheet(sheetName, dataArray) {
  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = spreadsheet.getSheetByName(sheetName);

  if (!sheet) {
    sheet = spreadsheet.insertSheet(sheetName);
  }
  
  sheet.clearContents(); 

  if (!dataArray || dataArray.length === 0) {
    // Keep a header row in empty sheets so they can be identified.
    sheet.appendRow(['id']);
    return;
  }
  
  const headers = [...new Set(dataArray.flatMap(obj => Object.keys(obj)))];
  sheet.appendRow(headers);

  const rows = dataArray.map(obj => {
    return headers.map(header => {
      const value = obj[header];
      if (typeof value === 'object' && value !== null) {
        return JSON.stringify(value);
      }
      return value !== undefined && value !== null ? value : "";
    });
  });

  if (rows.length > 0) {
    sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
  }
}

function saveContentData(data) {
  // data is now an object like { banners: [...], reels: [...] } or just { banners: [...] }
  const hasReels = data.hasOwnProperty('reels');
  const hasTestimonials = data.hasOwnProperty('testimonials');
  const hasBanners = data.hasOwnProperty('banners');
  const hasServices = data.hasOwnProperty('services');

  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  const findSheet = (name) => spreadsheet.getSheets().find(s => s.getName().toLowerCase() === name.toLowerCase());
  const websiteDataSheet = findSheet('websitedata');

  // --- Homepage Content Saving Logic (Reels, Testimonials, Banners) ---
  if (hasReels || hasTestimonials || hasBanners) {
    const homepageContentTypes = [];
    if (hasReels) homepageContentTypes.push('Reel');
    if (hasTestimonials) homepageContentTypes.push('Testimonial');
    if (hasBanners) homepageContentTypes.push('Banner');

    if (websiteDataSheet) {
      const sheetName = websiteDataSheet.getName();
      const existingData = getSheetData(sheetName);
      
      // Filter out existing data for the types we are updating
      const baseData = existingData.filter(item => {
        const itemType = item.type || '';
        const itemTypeLower = itemType.toLowerCase();
        
        if (hasReels && itemTypeLower === 'reel') return false;
        if (hasTestimonials && itemTypeLower === 'testimonial') return false;
        if (hasBanners && itemTypeLower === 'banner') return false;
        return true;
      });
      
      // Combine the other data with the new data from the payload
      const consolidatedHomepageData = [
        ...baseData,
        ...(hasReels ? data.reels : []),
        ...(hasTestimonials ? data.testimonials : []),
        ...(hasBanners ? data.banners : [])
      ];

      saveDataToSheet(sheetName, consolidatedHomepageData);

    } else {
      // Fallback to separate sheets logic. Only update sheets for which we received data.
      if (hasReels) saveDataToSheet('Reels', data.reels);
      if (hasTestimonials) saveDataToSheet('Testimonials', data.testimonials);
      if (hasBanners) saveDataToSheet('Banners', data.banners);
    }
  }

  // --- Service Saving Logic ---
  if (hasServices) {
    const allServices = data.services;

    // Group services by segment
    const servicesBySegment = allServices.reduce((acc, service) => {
      if (service.hasOwnProperty('reviews')) {
        delete service.reviews;
      }
      const jsonArrayHeaders = ['imageUrls', 'features', 'galleryUrls'];
      jsonArrayHeaders.forEach(header => {
        if (service.hasOwnProperty(header) && !Array.isArray(service[header])) {
          service[header] = [service[header]];
        }
      });

      const segment = service.segment || 'Uncategorized';
      if (!acc[segment]) {
        acc[segment] = [];
      }
      acc[segment].push(service);
      return acc;
    }, {});

    const allSheetNames = spreadsheet.getSheets().map(s => s.getName());
    
    const existingServiceSheetNames = allSheetNames.filter(name => {
        const lowerName = name.toLowerCase();
        return !RESERVED_SHEET_NAMES.includes(lowerName);
    });

    const currentSegments = Object.keys(servicesBySegment);
    const currentSanitizedSheetNames = currentSegments.map(sanitizeSheetName);

    // Save current service data to their respective sheets
    currentSegments.forEach(segment => {
      const sheetName = sanitizeSheetName(segment);
      const segmentData = servicesBySegment[segment];
      saveDataToSheet(sheetName, segmentData);
    });
    
    // Clear any existing service sheets that are no longer in use
    existingServiceSheetNames.forEach(sheetName => {
      if (!currentSanitizedSheetNames.includes(sheetName)) {
        saveDataToSheet(sheetName, []); // save an empty array to clear it
      }
    });

    // Finally, attempt to delete the old "Services" sheet if it exists, as it is now obsolete.
    const oldServicesSheet = spreadsheet.getSheetByName('Services');
    if (oldServicesSheet) {
      spreadsheet.deleteSheet(oldServicesSheet);
    }
  }

  return { message: 'Content saved successfully.' };
}


// --- Cloudflare R2 Upload Function ---

function uploadMedia(payload) {
    const { base64Data, fileName, contentType, folder } = payload;
    const data = Utilities.base64Decode(base64Data.split(',')[1]);
    const blob = Utilities.newBlob(data, contentType, fileName);
    
    const objectName = folder + '/' + new Date().getTime() + '-' + fileName.replace(/\s+/g, '-');
    const url = "https://" + ACCOUNT_ID + ".r2.cloudflarestorage.com/" + BUCKET_NAME + "/" + objectName;
    const publicUrl = "https://" + BUCKET_URL + "/" + objectName;

    const date = new Date().toUTCString();
    
    const stringToSign = "PUT\\n\\n" + contentType + "\\n" + date + "\\nx-amz-date:" + date + "\\n/" + BUCKET_NAME + "/" + objectName;
    
    const signature = Utilities.computeHmacSha1Signature(stringToSign, SECRET_ACCESS_KEY);
    const auth = "AWS " + ACCESS_KEY_ID + ":" + Utilities.base64Encode(signature);

    const headers = {
        "Authorization": auth,
        "x-amz-date": date,
        "Content-Type": contentType
    };

    const options = {
        "method": "PUT",
        "headers": headers,
        "payload": blob,
        "muteHttpExceptions": true
    };

    const response = UrlFetchApp.fetch(url, options);
    
    if (response.getResponseCode() >= 200 && response.getResponseCode() < 300) {
        return { url: publicUrl };
    } else {
        throw new Error("Upload failed: " + response.getContentText());
    }
}
```