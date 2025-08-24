/**
 * Browse page functionality for FoodShare app
 * Handles map display, filtering, and realtime updates
 */

import { requireAuth, ensureProfileRole } from './app.js';
import { fetchAvailableListings, formatTimeUntilExpiry } from './listings.js';
import { createClaim, subscribeToFoodListings, subscribeToClaims } from './claims.js';
import { 
    initMap, 
    addMarker, 
    clearMarkers, 
    fitToMarkers, 
    focusMarker, 
    getCurrentLocation,
    calculateDistance,
    formatDistance
} from './map.js';

// Global variables
let map = null;
let markers = [];
let currentListings = [];
let userLocation = null;
let unsubscribeFoodListings = null;
let unsubscribeClaims = null;
let selectedListingId = null;

/**
 * Initialize the browse page
 */
async function initBrowsePage() {
    try {
        // Require authentication
        if (!await requireAuth()) return;
        
        // Ensure user has receiver role
        if (!await ensureProfileRole()) return;
        
        // Check if user is receiver
        const userProfile = await getProfile();
        if (userProfile.role !== 'receiver') {
            window.location.href = 'dashboard.html';
            return;
        }
        
        // Initialize map
        initBrowseMap();
        
        // Set up event handlers
        setupEventHandlers();
        
        // Try to get user location
        await getUserLocation();
        
        // Load initial listings
        await loadListings();
        
        // Set up realtime subscriptions
        setupRealtimeSubscriptions();
        
    } catch (error) {
        console.error('Failed to initialize browse page:', error);
        showToast('Failed to initialize page', 'error');
    }
}

/**
 * Initialize the browse map
 */
function initBrowseMap() {
    // Initialize map centered on default location (NYC)
    map = initMap('map', { lat: 40.7128, lng: -74.0060, zoom: 10 });
}

/**
 * Set up event handlers for filters and interactions
 */
function setupEventHandlers() {
    // Filter change handlers
    document.getElementById('veg-only').onchange = handleFilterChange;
    document.getElementById('min-servings').onchange = handleFilterChange;
    document.getElementById('max-distance').onchange = handleFilterChange;
    document.getElementById('expires-within').onchange = handleFilterChange;
    
    // Use location button
    document.getElementById('use-location-btn').onclick = getUserLocation;
    
    // Close drawer button
    document.getElementById('close-drawer').onclick = closeDetailDrawer;
    
    // Claim button
    document.getElementById('claim-btn').onclick = handleClaim;
}

/**
 * Get user's current location
 */
async function getUserLocation() {
    try {
        const location = await getCurrentLocation();
        userLocation = location;
        
        // Center map on user location
        map.setView([location.lat, location.lng], 13);
        
        // Reload listings with new location
        await loadListings();
        
        showToast('Location updated!', 'success');
        
    } catch (error) {
        console.log('Geolocation failed:', error);
        showToast('Could not get your location. Using default area.', 'warning');
        
        // Fallback to default location
        userLocation = null;
    }
}

/**
 * Handle filter changes
 */
async function handleFilterChange() {
    await loadListings();
}

/**
 * Load and display listings based on current filters
 */
async function loadListings() {
    try {
        showLoading(true);
        
        // Get current filter values
        const filters = getCurrentFilters();
        
        // Fetch listings
        const listings = await fetchAvailableListings(filters, userLocation);
        currentListings = listings;
        
        // Update UI
        updateMapMarkers(listings);
        updateResultsList(listings);
        updateResultsCount(listings.length);
        
    } catch (error) {
        console.error('Error loading listings:', error);
        showToast('Failed to load listings', 'error');
    } finally {
        showLoading(false);
    }
}

/**
 * Get current filter values
 */
function getCurrentFilters() {
    return {
        vegetarian: document.getElementById('veg-only').checked,
        minServings: parseInt(document.getElementById('min-servings').value) || 1,
        maxDistance: parseFloat(document.getElementById('max-distance').value) || 10,
        expiresWithin: parseInt(document.getElementById('expires-within').value) || 4
    };
}

/**
 * Update map markers for listings
 */
function updateMapMarkers(listings) {
    // Clear existing markers
    clearMarkers(map, markers);
    
    // Add new markers
    listings.forEach(listing => {
        const marker = addMarker(map, {
            lat: listing.lat,
            lng: listing.lng,
            title: listing.title,
            id: listing.id,
            html: createMarkerPopup(listing)
        });
        
        // Add click handler to focus on listing
        marker.on('click', () => {
            focusMarker(map, marker);
            showDetailDrawer(listing);
        });
        
        markers.push(marker);
    });
    
    // Fit map to show all markers
    if (markers.length > 0) {
        fitToMarkers(map, markers);
    }
}

/**
 * Create popup content for map marker
 */
function createMarkerPopup(listing) {
    return `
        <div class="p-2">
            <h4 class="font-medium text-gray-900">${listing.title}</h4>
            <p class="text-sm text-gray-600">${listing.servings} servings</p>
            <p class="text-xs text-gray-500">${listing.vegetarian ? '🥬 Vegetarian' : '🍖 Non-vegetarian'}</p>
            ${userLocation ? `<p class="text-xs text-blue-600">${formatDistance(calculateDistance(userLocation.lat, userLocation.lng, listing.lat, listing.lng))} away</p>` : ''}
        </div>
    `;
}

/**
 * Update the results list
 */
function updateResultsList(listings) {
    const resultsList = document.getElementById('results-list');
    const loadingState = document.getElementById('loading-state');
    const emptyState = document.getElementById('empty-state');
    
    // Hide loading state
    loadingState.classList.add('hidden');
    
    if (listings.length === 0) {
        // Show empty state
        emptyState.classList.remove('hidden');
        resultsList.innerHTML = '';
        return;
    }
    
    // Hide empty state
    emptyState.classList.add('hidden');
    
    // Create listing cards
    const cardsHtml = listings.map(listing => createListingCard(listing)).join('');
    resultsList.innerHTML = cardsHtml;
    
    // Add click handlers to cards
    listings.forEach((listing, index) => {
        const card = resultsList.children[index];
        if (card) {
            card.onclick = () => {
                showDetailDrawer(listing);
                focusMarker(map, markers[index]);
            };
        }
    });
}

/**
 * Create a listing card
 */
function createListingCard(listing) {
    const distance = userLocation ? calculateDistance(userLocation.lat, userLocation.lng, listing.lat, listing.lng) : null;
    const timeLeft = formatTimeUntilExpiry(listing.expires_at);
    
    return `
        <div class="border rounded-lg p-4 hover:shadow-md transition-shadow cursor-pointer bg-white">
            <div class="flex space-x-4">
                <!-- Photo -->
                <div class="flex-shrink-0">
                    ${listing.photo_url ? 
                        `<img src="${listing.photo_url}" alt="${listing.title}" class="w-20 h-20 object-cover rounded-lg">` : 
                        `<div class="w-20 h-20 bg-gray-200 rounded-lg flex items-center justify-center text-gray-400 text-xs">No Photo</div>`
                    }
                </div>
                
                <!-- Content -->
                <div class="flex-1 min-w-0">
                    <h3 class="text-lg font-medium text-gray-900 truncate">${listing.title}</h3>
                    <p class="text-sm text-gray-600 mt-1 line-clamp-2">${listing.description || 'No description'}</p>
                    
                    <div class="mt-3 space-y-1">
                        <div class="flex items-center space-x-4 text-sm text-gray-500">
                            <span>🍽️ ${listing.servings} servings</span>
                            ${distance ? `<span>📍 ${formatDistance(distance)}</span>` : ''}
                            <span>⏰ ${timeLeft}</span>
                        </div>
                        
                        <div class="flex items-center space-x-2">
                            ${listing.vegetarian ? '<span class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">🥬 Vegetarian</span>' : ''}
                            <span class="text-xs text-gray-500">by ${listing.profiles?.full_name || 'Anonymous'}</span>
                        </div>
                    </div>
                </div>
                
                <!-- Arrow -->
                <div class="flex-shrink-0 flex items-center">
                    <svg class="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"></path>
                    </svg>
                </div>
            </div>
        </div>
    `;
}

/**
 * Update results count
 */
function updateResultsCount(count) {
    document.getElementById('results-count').textContent = count;
}

/**
 * Show loading state
 */
function showLoading(loading) {
    const loadingState = document.getElementById('loading-state');
    if (loading) {
        loadingState.classList.remove('hidden');
    } else {
        loadingState.classList.add('hidden');
    }
}

/**
 * Show detail drawer for a listing
 */
function showDetailDrawer(listing) {
    selectedListingId = listing.id;
    
    const drawer = document.getElementById('detail-drawer');
    const content = document.getElementById('drawer-content');
    
    // Populate content
    content.innerHTML = createDetailContent(listing);
    
    // Show drawer
    drawer.classList.remove('hidden');
    
    // Disable body scroll
    document.body.style.overflow = 'hidden';
}

/**
 * Create detail content for drawer
 */
function createDetailContent(listing) {
    const distance = userLocation ? calculateDistance(userLocation.lat, userLocation.lng, listing.lat, listing.lng) : null;
    const timeLeft = formatTimeUntilExpiry(listing.expires_at);
    const readyTime = new Date(listing.ready_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const expiryTime = new Date(listing.expires_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    
    return `
        <div class="space-y-4">
            <!-- Photo -->
            ${listing.photo_url ? 
                `<img src="${listing.photo_url}" alt="${listing.title}" class="w-full h-48 object-cover rounded-lg">` : 
                `<div class="w-full h-48 bg-gray-200 rounded-lg flex items-center justify-center text-gray-400">No Photo Available</div>`
            }
            
            <!-- Title and Description -->
            <div>
                <h4 class="text-xl font-medium text-gray-900">${listing.title}</h4>
                <p class="text-gray-600 mt-2">${listing.description || 'No description provided'}</p>
            </div>
            
            <!-- Key Details -->
            <div class="grid grid-cols-2 gap-4">
                <div class="bg-gray-50 p-3 rounded-lg">
                    <div class="text-sm text-gray-500">Servings</div>
                    <div class="font-medium">${listing.servings}</div>
                </div>
                <div class="bg-gray-50 p-3 rounded-lg">
                    <div class="text-sm text-gray-500">Type</div>
                    <div class="font-medium">${listing.vegetarian ? '🥬 Vegetarian' : '🍖 Non-vegetarian'}</div>
                </div>
            </div>
            
            <!-- Time Details -->
            <div class="space-y-2">
                <div class="flex justify-between">
                    <span class="text-gray-500">Ready at:</span>
                    <span class="font-medium">${readyTime}</span>
                </div>
                <div class="flex justify-between">
                    <span class="text-gray-500">Expires at:</span>
                    <span class="font-medium">${expiryTime}</span>
                </div>
                <div class="flex justify-between">
                    <span class="text-gray-500">Time left:</span>
                    <span class="font-medium text-orange-600">${timeLeft}</span>
                </div>
            </div>
            
            <!-- Location -->
            <div>
                <div class="text-sm text-gray-500 mb-1">Pickup Location</div>
                <div class="font-medium">${listing.address_text}</div>
                ${distance ? `<div class="text-sm text-blue-600 mt-1">📍 ${formatDistance(distance)} away</div>` : ''}
            </div>
            
            <!-- Allergens -->
            ${listing.allergens && listing.allergens.length > 0 ? `
                <div>
                    <div class="text-sm text-gray-500 mb-1">Allergens</div>
                    <div class="flex flex-wrap gap-2">
                        ${listing.allergens.map(allergen => 
                            `<span class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-800">${allergen}</span>`
                        ).join('')}
                    </div>
                </div>
            ` : ''}
            
            <!-- Donor Info -->
            <div class="bg-gray-50 p-3 rounded-lg">
                <div class="text-sm text-gray-500">Shared by</div>
                <div class="font-medium">${listing.profiles?.full_name || 'Anonymous'}</div>
                ${listing.contact_phone ? `<div class="text-sm text-gray-600">📞 ${listing.contact_phone}</div>` : ''}
            </div>
        </div>
    `;
}

/**
 * Close detail drawer
 */
function closeDetailDrawer() {
    const drawer = document.getElementById('detail-drawer');
    drawer.classList.add('hidden');
    
    // Re-enable body scroll
    document.body.style.overflow = '';
    
    selectedListingId = null;
}

/**
 * Handle claim button click
 */
async function handleClaim() {
    if (!selectedListingId) return;
    
    try {
        // Show loading state
        setClaimLoading(true);
        
        // Create claim
        const result = await createClaim(selectedListingId);
        
        if (result.success) {
            showToast('Food claimed successfully!', 'success');
            closeDetailDrawer();
            
            // Reload listings to show updated status
            await loadListings();
        } else {
            throw new Error(result.error);
        }
        
    } catch (error) {
        console.error('Error claiming food:', error);
        showToast(error.message || 'Failed to claim food', 'error');
    } finally {
        setClaimLoading(false);
    }
}

/**
 * Set claim button loading state
 */
function setClaimLoading(loading) {
    const claimText = document.getElementById('claim-text');
    const claimLoading = document.getElementById('claim-loading');
    const claimBtn = document.getElementById('claim-btn');
    
    if (loading) {
        claimBtn.disabled = true;
        claimText.classList.add('hidden');
        claimLoading.classList.remove('hidden');
    } else {
        claimBtn.disabled = false;
        claimText.classList.remove('hidden');
        claimLoading.classList.add('hidden');
    }
}

/**
 * Set up realtime subscriptions
 */
function setupRealtimeSubscriptions() {
    // Subscribe to food listing changes
    unsubscribeFoodListings = subscribeToFoodListings((payload) => {
        handleFoodListingChange(payload);
    });
    
    // Subscribe to claim changes
    unsubscribeClaims = subscribeToClaims((payload) => {
        handleClaimChange(payload);
    });
}

/**
 * Handle food listing changes from realtime
 */
function handleFoodListingChange(payload) {
    const { eventType, new: newRecord, old: oldRecord } = payload;
    
    if (eventType === 'UPDATE') {
        // Update existing listing
        const index = currentListings.findIndex(l => l.id === newRecord.id);
        if (index !== -1) {
            currentListings[index] = { ...currentListings[index], ...newRecord };
            
            // Update UI if listing is no longer available
            if (newRecord.status !== 'available') {
                currentListings.splice(index, 1);
            }
            
            // Refresh display
            updateMapMarkers(currentListings);
            updateResultsList(currentListings);
            updateResultsCount(currentListings.length);
        }
    } else if (eventType === 'DELETE') {
        // Remove deleted listing
        currentListings = currentListings.filter(l => l.id !== oldRecord.id);
        
        // Refresh display
        updateMapMarkers(currentListings);
        updateResultsList(currentListings);
        updateResultsCount(currentListings.length);
    }
}

/**
 * Handle claim changes from realtime
 */
function handleClaimChange(payload) {
    const { eventType, new: newRecord } = payload;
    
    if (eventType === 'INSERT') {
        // New claim created - check if it affects current listings
        const listingIndex = currentListings.findIndex(l => l.id === newRecord.listing_id);
        if (listingIndex !== -1) {
            // Update listing status
            currentListings[listingIndex].status = 'claimed';
            currentListings[listingIndex].claimed_by = newRecord.receiver_id;
            
            // Remove from available listings
            currentListings.splice(listingIndex, 1);
            
            // Refresh display
            updateMapMarkers(currentListings);
            updateResultsList(currentListings);
            updateResultsCount(currentListings.length);
        }
    }
}

/**
 * Get user profile (helper function)
 */
async function getProfile() {
    try {
        const { getProfile } = await import('./supabase.js');
        return await getProfile();
    } catch (error) {
        console.error('Error getting profile:', error);
        return null;
    }
}

/**
 * Show toast message
 */
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const content = document.getElementById('toast-content');
    
    if (container && content) {
        content.textContent = message;
        content.className = `px-4 py-3 rounded-md shadow-lg ${
            type === 'success' ? 'bg-green-500 text-white' : 
            type === 'error' ? 'bg-red-500 text-white' : 
            type === 'warning' ? 'bg-yellow-500 text-white' : 
            'bg-blue-500 text-white'
        }`;
        
        container.classList.remove('hidden');
        
        // Auto-hide after 5 seconds
        setTimeout(() => {
            container.classList.add('hidden');
        }, 5000);
    }
}

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    if (unsubscribeFoodListings) unsubscribeFoodListings();
    if (unsubscribeClaims) unsubscribeClaims();
});

// Initialize page when DOM is loaded
document.addEventListener('DOMContentLoaded', initBrowsePage); 