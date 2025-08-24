/**
 * Listing page specific functionality for FoodShare app
 * Handles map initialization, form submission, and photo preview
 */

import { requireAuth, ensureProfileRole } from './app.js';
import { createListing } from './listings.js';
import { validateImageFile } from './storage.js';

// Global variables
let map = null;
let marker = null;
let currentPosition = null;

/**
 * Initialize the listing page
 */
async function initListingPage() {
    try {
        // Require authentication
        if (!await requireAuth()) return;
        
        // Ensure user has donor role
        if (!await ensureProfileRole()) return;
        
        // Check if user is donor
        const userProfile = await getProfile();
        if (userProfile.role !== 'donor') {
            window.location.href = 'dashboard.html';
            return;
        }
        
        // Initialize map
        initMap();
        
        // Set up form handling
        setupFormHandling();
        
        // Set up photo preview
        setupPhotoPreview();
        
        // Set default times
        setDefaultTimes();
        
    } catch (error) {
        console.error('Failed to initialize listing page:', error);
        showError('Failed to initialize page');
    }
}

/**
 * Initialize Leaflet map
 */
function initMap() {
    // Initialize map centered on a default location (New York City)
    map = L.map('map').setView([40.7128, -74.0060], 10);
    
    // Add OpenStreetMap tiles
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors'
    }).addTo(map);
    
    // Add click handler to set location
    map.on('click', onMapClick);
    
    // Try to get user's current location
    getUserLocation();
}

/**
 * Handle map click to set location
 */
function onMapClick(e) {
    const { lat, lng } = e.latlng;
    
    // Update marker
    if (marker) {
        map.removeLayer(marker);
    }
    
    marker = L.marker([lat, lng]).addTo(map);
    
    // Update form fields
    document.getElementById('lat').value = lat.toFixed(6);
    document.getElementById('lng').value = lng.toFixed(6);
    
    // Reverse geocode to get address
    reverseGeocode(lat, lng);
}

/**
 * Get user's current location
 */
function getUserLocation() {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                currentPosition = position;
                const { latitude, longitude } = position.coords;
                
                // Center map on user location
                map.setView([latitude, longitude], 13);
                
                // Add marker for current location
                if (marker) {
                    map.removeLayer(marker);
                }
                
                marker = L.marker([latitude, longitude]).addTo(map);
                
                // Update form fields
                document.getElementById('lat').value = latitude.toFixed(6);
                document.getElementById('lng').value = longitude.toFixed(6);
                
                // Reverse geocode to get address
                reverseGeocode(latitude, longitude);
            },
            (error) => {
                console.log('Geolocation error:', error);
                // Keep default location (NYC)
            }
        );
    }
}

/**
 * Use my location button handler
 */
function useMyLocation() {
    if (currentPosition) {
        const { latitude, longitude } = currentPosition.coords;
        
        // Center map on user location
        map.setView([latitude, longitude], 13);
        
        // Update marker
        if (marker) {
            map.removeLayer(marker);
        }
        
        marker = L.marker([latitude, longitude]).addTo(map);
        
        // Update form fields
        document.getElementById('lat').value = latitude.toFixed(6);
        document.getElementById('lng').value = longitude.toFixed(6);
        
        // Reverse geocode to get address
        reverseGeocode(latitude, longitude);
    } else {
        showError('Location not available. Please allow location access or click on the map.');
    }
}

/**
 * Reverse geocode coordinates to get address
 */
async function reverseGeocode(lat, lng) {
    try {
        // Use OpenStreetMap Nominatim API (free)
        const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`
        );
        
        if (response.ok) {
            const data = await response.json();
            if (data.display_name) {
                document.getElementById('address_text').value = data.display_name;
            }
        }
    } catch (error) {
        console.log('Reverse geocoding failed:', error);
        // User can manually enter address
    }
}

/**
 * Set up form handling
 */
function setupFormHandling() {
    const form = document.getElementById('listing-form');
    const useLocationBtn = document.getElementById('use-location-btn');
    
    if (form) {
        form.onsubmit = handleFormSubmit;
    }
    
    if (useLocationBtn) {
        useLocationBtn.onclick = useMyLocation;
    }
}

/**
 * Handle form submission
 */
async function handleFormSubmit(e) {
    e.preventDefault();
    
    try {
        // Show loading state
        setLoadingState(true);
        
        // Validate form
        if (!validateForm()) {
            setLoadingState(false);
            return;
        }
        
        // Create FormData
        const formData = new FormData(e.target);
        
        // Create listing
        const result = await createListing(formData);
        
        if (result.success) {
            showSuccess('Food listing created successfully!');
            
            // Redirect to dashboard after a short delay
            setTimeout(() => {
                window.location.href = 'dashboard.html';
            }, 1500);
        } else {
            throw new Error(result.error);
        }
        
    } catch (error) {
        console.error('Error creating listing:', error);
        showError(error.message || 'Failed to create listing');
    } finally {
        setLoadingState(false);
    }
}

/**
 * Validate form data
 */
function validateForm() {
    const title = document.getElementById('title').value.trim();
    const servings = parseInt(document.getElementById('servings').value);
    const readyAt = document.getElementById('ready_at').value;
    const expiresAt = document.getElementById('expires_at').value;
    const addressText = document.getElementById('address_text').value.trim();
    const lat = parseFloat(document.getElementById('lat').value);
    const lng = parseFloat(document.getElementById('lng').value);
    
    if (!title) {
        showError('Please enter a food title');
        return false;
    }
    
    if (!servings || servings < 1) {
        showError('Please enter a valid number of servings (minimum 1)');
        return false;
    }
    
    if (!readyAt) {
        showError('Please select when the food will be ready');
        return false;
    }
    
    if (!expiresAt) {
        showError('Please select when the food expires');
        return false;
    }
    
    if (!addressText) {
        showError('Please enter an address');
        return false;
    }
    
    if (isNaN(lat) || isNaN(lng)) {
        showError('Please set a location on the map');
        return false;
    }
    
    const now = new Date();
    const readyDate = new Date(readyAt);
    const expiryDate = new Date(expiresAt);
    
    if (readyDate <= now) {
        showError('Ready time must be in the future');
        return false;
    }
    
    if (expiryDate <= readyDate) {
        showError('Expiry time must be after ready time');
        return false;
    }
    
    return true;
}

/**
 * Set up photo preview functionality
 */
function setupPhotoPreview() {
    const photoInput = document.getElementById('photo');
    const photoPreview = document.getElementById('photo-preview');
    const previewImg = document.getElementById('preview-img');
    const removePhotoBtn = document.getElementById('remove-photo');
    
    if (photoInput) {
        photoInput.onchange = (e) => {
            const file = e.target.files[0];
            if (file) {
                // Validate file
                const validation = validateImageFile(file);
                if (!validation.isValid) {
                    showError(validation.message);
                    e.target.value = '';
                    return;
                }
                
                // Show preview
                const reader = new FileReader();
                reader.onload = (e) => {
                    previewImg.src = e.target.result;
                    photoPreview.classList.remove('hidden');
                };
                reader.readAsDataURL(file);
            }
        };
    }
    
    if (removePhotoBtn) {
        removePhotoBtn.onclick = () => {
            photoInput.value = '';
            photoPreview.classList.add('hidden');
        };
    }
}

/**
 * Set default times for ready_at and expires_at
 */
function setDefaultTimes() {
    const now = new Date();
    const readyAt = new Date(now.getTime() + 60 * 60 * 1000); // 1 hour from now
    const expiresAt = new Date(now.getTime() + 4 * 60 * 60 * 1000); // 4 hours from now
    
    // Format for datetime-local input
    const formatDateTime = (date) => {
        return date.toISOString().slice(0, 16);
    };
    
    document.getElementById('ready_at').value = formatDateTime(readyAt);
    document.getElementById('expires_at').value = formatDateTime(expiresAt);
}

/**
 * Set loading state for submit button
 */
function setLoadingState(loading) {
    const submitBtn = document.getElementById('submit-btn');
    const submitText = document.getElementById('submit-text');
    const submitLoading = document.getElementById('submit-loading');
    
    if (loading) {
        submitBtn.disabled = true;
        submitText.classList.add('hidden');
        submitLoading.classList.remove('hidden');
    } else {
        submitBtn.disabled = false;
        submitText.classList.remove('hidden');
        submitLoading.classList.add('hidden');
    }
}

/**
 * Show success message
 */
function showSuccess(message) {
    showMessage(message, 'success');
}

/**
 * Show error message
 */
function showError(message) {
    showMessage(message, 'error');
}

/**
 * Show message in the message container
 */
function showMessage(message, type) {
    const container = document.getElementById('message-container');
    const content = document.getElementById('message-content');
    
    if (container && content) {
        content.textContent = message;
        content.className = `px-4 py-3 rounded-md shadow-lg ${
            type === 'success' ? 'bg-green-500 text-white' : 'bg-red-500 text-white'
        }`;
        
        container.classList.remove('hidden');
        
        // Auto-hide after 5 seconds
        setTimeout(() => {
            container.classList.add('hidden');
        }, 5000);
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

// Initialize page when DOM is loaded
document.addEventListener('DOMContentLoaded', initListingPage); 