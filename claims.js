/**
 * Claims management for FoodShare app
 * Handles creating claims and realtime subscriptions
 */

import { getSupabase, getUser } from './supabase.js';

/**
 * Create a claim for a food listing
 * @param {string} listingId - ID of the food listing to claim
 * @returns {Promise<Object>} Result object with success status and data/error
 */
export async function createClaim(listingId) {
    try {
        const supabase = getSupabase();
        const user = await getUser();
        
        if (!user) {
            throw new Error('User not authenticated');
        }
        
        // Get user profile to check role
        const { data: profile, error: profileError } = await supabase
            .from('profiles')
            .select('role')
            .eq('id', user.id)
            .single();
        
        if (profileError) throw profileError;
        
        if (profile.role !== 'receiver') {
            throw new Error('Only receivers can claim food');
        }
        
        // Check if listing is still available
        const { data: listing, error: listingError } = await supabase
            .from('food_listings')
            .select('status, claimed_by')
            .eq('id', listingId)
            .single();
        
        if (listingError) throw listingError;
        
        if (listing.status !== 'available') {
            throw new Error('This food is no longer available');
        }
        
        if (listing.claimed_by) {
            throw new Error('This food has already been claimed');
        }
        
        // Create the claim
        const { data: claim, error: claimError } = await supabase
            .from('claims')
            .insert({
                listing_id: listingId,
                receiver_id: user.id,
                status: 'requested'
            })
            .select()
            .single();
        
        if (claimError) throw claimError;
        
        // Update the food listing to mark it as claimed
        const { error: updateError } = await supabase
            .from('food_listings')
            .update({
                status: 'claimed',
                claimed_by: user.id,
                updated_at: new Date().toISOString()
            })
            .eq('id', listingId);
        
        if (updateError) throw updateError;
        
        return { success: true, data: claim };
        
    } catch (error) {
        console.error('Error creating claim:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Get user's claims
 * @returns {Promise<Array>} Array of user's claims
 */
export async function getMyClaims() {
    try {
        const supabase = getSupabase();
        const user = await getUser();
        
        if (!user) {
            return [];
        }
        
        const { data, error } = await supabase
            .from('claims')
            .select(`
                *,
                food_listings (
                    id,
                    title,
                    description,
                    photo_url,
                    address_text,
                    lat,
                    lng,
                    servings,
                    vegetarian,
                    ready_at,
                    expires_at,
                    profiles!created_by(full_name, phone)
                )
            `)
            .eq('receiver_id', user.id)
            .order('created_at', { ascending: false });
        
        if (error) throw error;
        
        return data || [];
        
    } catch (error) {
        console.error('Error fetching claims:', error);
        return [];
    }
}

/**
 * Get incoming claims for donor's listings
 * @returns {Promise<Array>} Array of claims for donor's listings
 */
export async function getIncomingClaims() {
    try {
        const supabase = getSupabase();
        const user = await getUser();
        
        if (!user) {
            return [];
        }
        
        const { data, error } = await supabase
            .from('claims')
            .select(`
                *,
                food_listings (
                    id,
                    title,
                    description,
                    photo_url,
                    address_text,
                    lat,
                    lng,
                    servings,
                    vegetarian,
                    ready_at,
                    expires_at
                ),
                profiles!receiver_id(full_name, phone)
            `)
            .eq('food_listings.created_by', user.id)
            .eq('status', 'requested')
            .order('created_at', { ascending: false });
        
        if (error) throw error;
        
        return data || [];
        
    } catch (error) {
        console.error('Error fetching incoming claims:', error);
        return [];
    }
}

/**
 * Approve a claim
 * @param {string} claimId - ID of the claim to approve
 * @returns {Promise<Object>} Result object with success status and WhatsApp link
 */
export async function approveClaim(claimId) {
    try {
        const supabase = getSupabase();
        const user = await getUser();
        
        if (!user) {
            throw new Error('User not authenticated');
        }
        
        // Get claim to verify ownership and get receiver info
        const { data: claim, error: claimError } = await supabase
            .from('claims')
            .select(`
                *,
                food_listings!inner(id, created_by, title, address_text),
                profiles!receiver_id(full_name, phone)
            `)
            .eq('id', claimId)
            .eq('food_listings.created_by', user.id)
            .single();
        
        if (claimError) throw claimError;
        
        // Update claim status to approved
        const { error: updateClaimError } = await supabase
            .from('claims')
            .update({
                status: 'approved',
                updated_at: new Date().toISOString()
            })
            .eq('id', claimId);
        
        if (updateClaimError) throw updateClaimError;
        
        // Update food listing status to claimed
        const { error: updateListingError } = await supabase
            .from('food_listings')
            .update({
                status: 'claimed',
                claimed_by: claim.receiver_id,
                updated_at: new Date().toISOString()
            })
            .eq('id', claim.food_listings.id);
        
        if (updateListingError) throw updateListingError;
        
        // Generate WhatsApp deep link
        const whatsappLink = generateWhatsAppLink(claim);
        
        return { success: true, data: claim, whatsappLink };
        
    } catch (error) {
        console.error('Error approving claim:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Reject a claim
 * @param {string} claimId - ID of the claim to reject
 * @returns {Promise<Object>} Result object with success status
 */
export async function rejectClaim(claimId) {
    try {
        const supabase = getSupabase();
        const user = await getUser();
        
        if (!user) {
            throw new Error('User not authenticated');
        }
        
        // Get claim to verify ownership
        const { data: claim, error: claimError } = await supabase
            .from('claims')
            .select('*, food_listings!inner(created_by)')
            .eq('id', claimId)
            .eq('food_listings.created_by', user.id)
            .single();
        
        if (claimError) throw claimError;
        
        // Update claim status to rejected
        const { error: updateClaimError } = await supabase
            .from('claims')
            .update({
                status: 'rejected',
                updated_at: new Date().toISOString()
            })
            .eq('id', claimId);
        
        if (updateClaimError) throw updateClaimError;
        
        // Update food listing back to available
        const { error: updateListingError } = await supabase
            .from('food_listings')
            .update({
                status: 'available',
                claimed_by: null,
                updated_at: new Date().toISOString()
            })
            .eq('id', claim.food_listings.id);
        
        if (updateListingError) throw updateListingError;
        
        return { success: true };
        
    } catch (error) {
        console.error('Error rejecting claim:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Generate WhatsApp deep link for pickup coordination
 * @param {Object} claim - Claim object with receiver and listing info
 * @returns {string} WhatsApp deep link URL
 */
export function generateWhatsAppLink(claim) {
    const receiverPhone = claim.profiles?.phone;
    const donorPhone = claim.food_listings?.profiles?.phone;
    
    // Use receiver phone if available, otherwise donor phone
    const phone = receiverPhone || donorPhone;
    
    if (!phone) {
        return null;
    }
    
    // Clean phone number (remove spaces, dashes, etc.)
    const cleanPhone = phone.replace(/[\s\-\(\)]/g, '');
    
    // Add country code if not present (assume US for MVP)
    const phoneWithCode = cleanPhone.startsWith('1') ? cleanPhone : `1${cleanPhone}`;
    
    const message = encodeURIComponent(
        `Hi! I'm coordinating pickup for "${claim.food_listings.title}". ` +
        `Pickup address: ${claim.food_listings.address_text}. ` +
        `When would be a good time to meet?`
    );
    
    return `https://wa.me/${phoneWithCode}?text=${message}`;
}

/**
 * Cancel a claim
 * @param {string} claimId - ID of the claim to cancel
 * @returns {Promise<Object>} Result object with success status
 */
export async function cancelClaim(claimId) {
    try {
        const supabase = getSupabase();
        const user = await getUser();
        
        if (!user) {
            throw new Error('User not authenticated');
        }
        
        // Get claim to check ownership and listing
        const { data: claim, error: claimError } = await supabase
            .from('claims')
            .select('listing_id, receiver_id')
            .eq('id', claimId)
            .single();
        
        if (claimError) throw claimError;
        
        if (claim.receiver_id !== user.id) {
            throw new Error('You can only cancel your own claims');
        }
        
        // Update claim status to cancelled
        const { error: updateClaimError } = await supabase
            .from('claims')
            .update({
                status: 'cancelled',
                updated_at: new Date().toISOString()
            })
            .eq('id', claimId);
        
        if (updateClaimError) throw updateClaimError;
        
        // Update food listing back to available
        const { error: updateListingError } = await supabase
            .from('food_listings')
            .update({
                status: 'available',
                claimed_by: null,
                updated_at: new Date().toISOString()
            })
            .eq('id', claim.listing_id);
        
        if (updateListingError) throw updateListingError;
        
        return { success: true };
        
    } catch (error) {
        console.error('Error cancelling claim:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Subscribe to realtime updates for food listings
 * @param {Function} callback - Function called when data changes
 * @returns {Function} Unsubscribe function
 */
export function subscribeToFoodListings(callback) {
    const supabase = getSupabase();
    
    const subscription = supabase
        .channel('food_listings_changes')
        .on(
            'postgres_changes',
            {
                event: '*',
                schema: 'public',
                table: 'food_listings'
            },
            (payload) => {
                callback(payload);
            }
        )
        .subscribe();
    
    // Return unsubscribe function
    return () => {
        subscription.unsubscribe();
    };
}

/**
 * Subscribe to realtime updates for claims
 * @param {Function} callback - Function called when data changes
 * @returns {Function} Unsubscribe function
 */
export function subscribeToClaims(callback) {
    const supabase = getSupabase();
    
    const subscription = supabase
        .channel('claims_changes')
        .on(
            'postgres_changes',
            {
                event: '*',
                schema: 'public',
                table: 'claims'
            },
            (payload) => {
                callback(payload);
            }
        )
        .subscribe();
    
    // Return unsubscribe function
    return () => {
        subscription.unsubscribe();
    };
}

/**
 * Get claim status display text
 * @param {string} status - Claim status
 * @returns {string} Formatted status text
 */
export function getClaimStatusText(status) {
    const statusMap = {
        'requested': '🟡 Requested',
        'approved': '🟢 Approved',
        'rejected': '🔴 Rejected',
        'cancelled': '⚫ Cancelled'
    };
    
    return statusMap[status] || status;
}

/**
 * Get claim status color for styling
 * @param {string} status - Claim status
 * @returns {string} Tailwind CSS color class
 */
export function getClaimStatusColor(status) {
    const colorMap = {
        'requested': 'text-yellow-600',
        'approved': 'text-green-600',
        'rejected': 'text-red-600',
        'cancelled': 'text-gray-600'
    };
    
    return colorMap[status] || 'text-gray-600';
}

/**
 * Check if a claim can be cancelled
 * @param {string} status - Claim status
 * @returns {boolean} Whether the claim can be cancelled
 */
export function canCancelClaim(status) {
    return status === 'requested';
}

/**
 * Get claim summary for dashboard
 * @returns {Promise<Object>} Summary object with counts by status
 */
export async function getClaimSummary() {
    try {
        const claims = await getMyClaims();
        
        const summary = {
            total: claims.length,
            requested: 0,
            approved: 0,
            rejected: 0,
            cancelled: 0
        };
        
        claims.forEach(claim => {
            summary[claim.status]++;
        });
        
        return summary;
        
    } catch (error) {
        console.error('Error getting claim summary:', error);
        return {
            total: 0,
            requested: 0,
            approved: 0,
            rejected: 0,
            cancelled: 0
        };
    }
}

/**
 * Format time until food is ready
 * @param {string} readyAt - Ready timestamp
 * @returns {string} Formatted time string
 */
export function formatTimeUntilReady(readyAt) {
    const now = new Date();
    const ready = new Date(readyAt);
    const diff = ready - now;
    
    if (diff <= 0) return 'Ready now';
    
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    
    if (hours > 0) {
        return `${hours}h ${minutes}m until ready`;
    } else {
        return `${minutes}m until ready`;
    }
}