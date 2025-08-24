/**
 * Listings CRUD operations for FoodShare app
 * Handles creating, reading, updating, and deleting food listings
 */

import { getSupabase, getUser } from './supabase.js';
import { processAndUploadImage, deleteImage } from './storage.js';

/**
 * Create a new food listing
 * @param {FormData} formData - Form data from the listing form
 * @returns {Promise<Object>} Result object with success status and data/error
 */
export async function createListing(formData) {
    try {
        const supabase = getSupabase();
        const user = await getUser();
        
        if (!user) {
            throw new Error('User not authenticated');
        }
        
        // Extract form data
        const title = formData.get('title');
        const description = formData.get('description');
        const vegetarian = formData.get('vegetarian') === 'on';
        const allergens = formData.get('allergens');
        const servings = parseInt(formData.get('servings'));
        const readyAt = formData.get('ready_at');
        const expiresAt = formData.get('expires_at');
        const addressText = formData.get('address_text');
        const lat = parseFloat(formData.get('lat'));
        const lng = parseFloat(formData.get('lng'));
        const contactPhone = formData.get('contact_phone');
        const photoFile = formData.get('photo');
        
        // Validation
        if (!title || !servings || !readyAt || !expiresAt || !addressText) {
            throw new Error('Please fill in all required fields');
        }
        
        if (servings < 1) {
            throw new Error('Servings must be at least 1');
        }
        
        const now = new Date();
        const readyDate = new Date(readyAt);
        const expiryDate = new Date(expiresAt);
        
        if (readyDate <= now) {
            throw new Error('Ready time must be in the future');
        }
        
        if (expiryDate <= readyDate) {
            throw new Error('Expiry time must be after ready time');
        }
        
        if (isNaN(lat) || isNaN(lng)) {
            throw new Error('Please set a location on the map');
        }
        
        // Process photo if provided
        let photoUrl = null;
        if (photoFile && photoFile.size > 0) {
            photoUrl = await processAndUploadImage(photoFile);
        }
        
        // Prepare listing data
        const listingData = {
            created_by: user.id,
            title,
            description: description || null,
            vegetarian,
            allergens: allergens ? allergens.split(',').map(a => a.trim()).filter(a => a) : [],
            servings,
            ready_at: readyAt,
            expires_at: expiresAt,
            address_text: addressText,
            lat,
            lng,
            photo_url: photoUrl,
            contact_phone: contactPhone || null,
            status: 'available'
        };
        
        // Insert into database
        const { data, error } = await supabase
            .from('food_listings')
            .insert(listingData)
            .select()
            .single();
        
        if (error) {
            // If database insert fails, delete uploaded photo
            if (photoUrl) {
                try {
                    await deleteImage(photoUrl);
                } catch (deleteError) {
                    console.error('Failed to delete uploaded photo after database error:', deleteError);
                }
            }
            throw error;
        }
        
        return { success: true, data };
        
    } catch (error) {
        console.error('Error creating listing:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Fetch user's own listings
 * @returns {Promise<Array>} Array of user's listings
 */
export async function fetchMyListings() {
    try {
        const supabase = getSupabase();
        const user = await getUser();
        
        if (!user) {
            return [];
        }
        
        const { data, error } = await supabase
            .from('food_listings')
            .select('*')
            .eq('created_by', user.id)
            .order('created_at', { ascending: false });
        
        if (error) throw error;
        
        return data || [];
        
    } catch (error) {
        console.error('Error fetching my listings:', error);
        return [];
    }
}

/**
 * Cancel a listing (set status to cancelled)
 * @param {string} listingId - ID of the listing to cancel
 * @returns {Promise<Object>} Result object with success status
 */
export async function cancelListing(listingId) {
    try {
        const supabase = getSupabase();
        const user = await getUser();
        
        if (!user) {
            throw new Error('User not authenticated');
        }
        
        // Update listing status to cancelled
        const { data, error } = await supabase
            .from('food_listings')
            .update({ 
                status: 'cancelled',
                updated_at: new Date().toISOString()
            })
            .eq('id', listingId)
            .eq('created_by', user.id) // Ensure user owns the listing
            .select()
            .single();
        
        if (error) throw error;
        
        return { success: true, data };
        
    } catch (error) {
        console.error('Error cancelling listing:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Update a listing
 * @param {string} listingId - ID of the listing to update
 * @param {Object} updateData - Data to update
 * @returns {Promise<Object>} Result object with success status and data/error
 */
export async function updateListing(listingId, updateData) {
    try {
        const supabase = getSupabase();
        const user = await getUser();
        
        if (!user) {
            throw new Error('User not authenticated');
        }
        
        // Add updated_at timestamp
        updateData.updated_at = new Date().toISOString();
        
        // Update listing
        const { data, error } = await supabase
            .from('food_listings')
            .update(updateData)
            .eq('id', listingId)
            .eq('created_by', user.id) // Ensure user owns the listing
            .select()
            .single();
        
        if (error) throw error;
        
        return { success: true, data };
        
    } catch (error) {
        console.error('Error updating listing:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Delete a listing and its associated photo
 * @param {string} listingId - ID of the listing to delete
 * @returns {Promise<Object>} Result object with success status
 */
export async function deleteListing(listingId) {
    try {
        const supabase = getSupabase();
        const user = await getUser();
        
        if (!user) {
            throw new Error('User not authenticated');
        }
        
        // Get listing to check if it has a photo
        const { data: listing, error: fetchError } = await supabase
            .from('food_listings')
            .select('photo_url')
            .eq('id', listingId)
            .eq('created_by', user.id)
            .single();
        
        if (fetchError) throw fetchError;
        
        // Delete photo if it exists
        if (listing.photo_url) {
            try {
                await deleteImage(listing.photo_url);
            } catch (deleteError) {
                console.error('Failed to delete photo:', deleteError);
            }
        }
        
        // Delete listing from database
        const { error } = await supabase
            .from('food_listings')
            .delete()
            .eq('id', listingId)
            .eq('created_by', user.id);
        
        if (error) throw error;
        
        return { success: true };
        
    } catch (error) {
        console.error('Error deleting listing:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Get listing by ID
 * @param {string} listingId - ID of the listing to fetch
 * @returns {Promise<Object|null>} Listing object or null if not found
 */
export async function getListingById(listingId) {
    try {
        const supabase = getSupabase();
        
        const { data, error } = await supabase
            .from('food_listings')
            .select('*, profiles!created_by(full_name, phone)')
            .eq('id', listingId)
            .single();
        
        if (error) throw error;
        
        return data;
        
    } catch (error) {
        console.error('Error fetching listing:', error);
        return null;
    }
}

/**
 * Get available food listings (for receivers)
 * @param {Object} filters - Filter options
 * @returns {Promise<Array>} Array of available listings
 */
export async function getAvailableListings(filters = {}) {
    try {
        const supabase = getSupabase();
        
        let query = supabase
            .from('food_listings')
            .select('*, profiles!created_by(full_name)')
            .eq('status', 'available')
            .gt('expires_at', new Date().toISOString()); // Only non-expired listings
        
        // Apply filters
        if (filters.vegetarian !== undefined) {
            query = query.eq('vegetarian', filters.vegetarian);
        }
        
        if (filters.allergens && filters.allergens.length > 0) {
            // Filter out listings with specified allergens
            query = query.not('allergens', 'cs', filters.allergens);
        }
        
        if (filters.maxDistance && filters.userLat && filters.userLng) {
            // Simple distance filtering (can be improved with PostGIS)
            // For now, we'll do client-side filtering
        }
        
        const { data, error } = await query
            .order('created_at', { ascending: false });
        
        if (error) throw error;
        
        let listings = data || [];
        
        // Apply distance filtering if needed
        if (filters.maxDistance && filters.userLat && filters.userLng) {
            listings = listings.filter(listing => {
                const distance = calculateDistance(
                    filters.userLat,
                    filters.userLng,
                    listing.lat,
                    listing.lng
                );
                return distance <= filters.maxDistance;
            });
        }
        
        return listings;
        
    } catch (error) {
        console.error('Error fetching available listings:', error);
        return [];
    }
}

/**
 * Fetch available listings with client-side filtering
 * @param {Object} filters - Filter options
 * @param {Object} userLocation - User's current location
 * @returns {Promise<Array>} Array of filtered available listings
 */
export async function fetchAvailableListings(filters = {}, userLocation = null) {
    try {
        const supabase = getSupabase();
        
        // Get all available, non-expired listings
        const { data, error } = await supabase
            .from('food_listings')
            .select('*, profiles!created_by(full_name)')
            .eq('status', 'available')
            .gt('expires_at', new Date().toISOString())
            .order('created_at', { ascending: false });
        
        if (error) throw error;
        
        let listings = data || [];
        
        // Apply client-side filters
        if (filters.vegetarian) {
            listings = listings.filter(listing => listing.vegetarian);
        }
        
        if (filters.minServings && filters.minServings > 1) {
            listings = listings.filter(listing => listing.servings >= filters.minServings);
        }
        
        if (filters.expiresWithin && filters.expiresWithin > 0) {
            const now = new Date();
            const cutoff = new Date(now.getTime() + filters.expiresWithin * 60 * 60 * 1000);
            listings = listings.filter(listing => new Date(listing.expires_at) <= cutoff);
        }
        
        // Apply distance filtering if user location is available
        if (userLocation && filters.maxDistance) {
            listings = listings.filter(listing => {
                const distance = calculateDistance(
                    userLocation.lat,
                    userLocation.lng,
                    listing.lat,
                    listing.lng
                );
                return distance <= filters.maxDistance;
            });
            
            // Sort by distance (closest first)
            listings.sort((a, b) => {
                const distA = calculateDistance(userLocation.lat, userLocation.lng, a.lat, a.lng);
                const distB = calculateDistance(userLocation.lat, userLocation.lng, b.lat, b.lng);
                return distA - distB;
            });
        }
        
        return listings;
        
    } catch (error) {
        console.error('Error fetching available listings:', error);
        return [];
    }
}

/**
 * Calculate distance between two coordinates using Haversine formula
 * @param {number} lat1 - First latitude
 * @param {number} lon1 - First longitude
 * @param {number} lat2 - Second latitude
 * @param {number} lon2 - Second longitude
 * @returns {number} Distance in kilometers
 */
function calculateDistance(lat1, lon1, lat2, lon2) {
    const R = 6371; // Earth's radius in kilometers
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
        Math.sin(dLat/2) * Math.sin(dLat/2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
        Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
}

/**
 * Format listing status for display
 * @param {string} status - Listing status
 * @returns {string} Formatted status
 */
export function formatStatus(status) {
    const statusMap = {
        'available': '🟢 Available',
        'claimed': '🟡 Claimed',
        'picked_up': '🟠 Picked Up',
        'delivered': '✅ Delivered',
        'cancelled': '❌ Cancelled',
        'expired': '⏰ Expired'
    };
    
    return statusMap[status] || status;
}

/**
 * Format time until expiry
 * @param {string} expiresAt - Expiry timestamp
 * @returns {string} Formatted time
 */
export function formatTimeUntilExpiry(expiresAt) {
    const now = new Date();
    const expiry = new Date(expiresAt);
    const diff = expiry - now;
    
    if (diff <= 0) return 'Expired';
    
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    
    if (days > 0) {
        return `${days}d ${hours}h`;
    } else if (hours > 0) {
        return `${hours}h ${minutes}m`;
    } else {
        return `${minutes}m`;
    }
} 