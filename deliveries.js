/**
 * Delivery management for FoodShare app
 * Handles volunteer tasks and delivery workflow
 */

import { getSupabase, getUser } from './supabase.js';

/**
 * Get available delivery tasks for volunteers
 * @returns {Promise<Array>} Array of available delivery tasks
 */
export async function getAvailableTasks() {
    try {
        const supabase = getSupabase();
        
        // Get approved claims that don't have a volunteer assigned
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
                ),
                profiles!receiver_id(full_name, phone)
            `)
            .eq('status', 'approved')
            .is('volunteer_id', null)
            .eq('food_listings.status', 'claimed')
            .order('created_at', { ascending: false });
        
        if (error) throw error;
        
        return data || [];
        
    } catch (error) {
        console.error('Error fetching available tasks:', error);
        return [];
    }
}

/**
 * Get volunteer's assigned tasks
 * @returns {Promise<Array>} Array of volunteer's tasks
 */
export async function getMyTasks() {
    try {
        const supabase = getSupabase();
        const user = await getUser();
        
        if (!user) {
            return [];
        }
        
        const { data, error } = await supabase
            .from('deliveries')
            .select(`
                *,
                claims (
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
                    ),
                    profiles!receiver_id(full_name, phone)
                )
            `)
            .eq('volunteer_id', user.id)
            .order('created_at', { ascending: false });
        
        if (error) throw error;
        
        return data || [];
        
    } catch (error) {
        console.error('Error fetching my tasks:', error);
        return [];
    }
}

/**
 * Take a delivery task
 * @param {string} claimId - ID of the claim to take
 * @returns {Promise<Object>} Result object with success status
 */
export async function takeTask(claimId) {
    try {
        const supabase = getSupabase();
        const user = await getUser();
        
        if (!user) {
            throw new Error('User not authenticated');
        }
        
        // Check if user is volunteer
        const { data: profile, error: profileError } = await supabase
            .from('profiles')
            .select('role')
            .eq('id', user.id)
            .single();
        
        if (profileError) throw profileError;
        
        if (profile.role !== 'volunteer') {
            throw new Error('Only volunteers can take delivery tasks');
        }
        
        // Check if claim is still available
        const { data: claim, error: claimError } = await supabase
            .from('claims')
            .select('status')
            .eq('id', claimId)
            .eq('status', 'approved')
            .single();
        
        if (claimError) throw claimError;
        
        // Create delivery record
        const { data: delivery, error: deliveryError } = await supabase
            .from('deliveries')
            .insert({
                claim_id: claimId,
                volunteer_id: user.id,
                status: 'assigned'
            })
            .select()
            .single();
        
        if (deliveryError) throw deliveryError;
        
        return { success: true, data: delivery };
        
    } catch (error) {
        console.error('Error taking task:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Update delivery status
 * @param {string} deliveryId - ID of the delivery to update
 * @param {string} status - New status (assigned, picked_up, delivered, cancelled)
 * @returns {Promise<Object>} Result object with success status
 */
export async function updateDeliveryStatus(deliveryId, status) {
    try {
        const supabase = getSupabase();
        const user = await getUser();
        
        if (!user) {
            throw new Error('User not authenticated');
        }
        
        // Get delivery to verify ownership
        const { data: delivery, error: deliveryError } = await supabase
            .from('deliveries')
            .select('*, claims(food_listings_id)')
            .eq('id', deliveryId)
            .eq('volunteer_id', user.id)
            .single();
        
        if (deliveryError) throw deliveryError;
        
        // Update delivery status
        const { error: updateError } = await supabase
            .from('deliveries')
            .update({
                status: status,
                updated_at: new Date().toISOString()
            })
            .eq('id', deliveryId);
        
        if (updateError) throw updateError;
        
        // If delivered, update food listing status
        if (status === 'delivered') {
            const { error: listingError } = await supabase
                .from('food_listings')
                .update({
                    status: 'delivered',
                    updated_at: new Date().toISOString()
                })
                .eq('id', delivery.claims.food_listings_id);
            
            if (listingError) throw listingError;
        }
        
        return { success: true };
        
    } catch (error) {
        console.error('Error updating delivery status:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Mark delivery as picked up
 * @param {string} deliveryId - ID of the delivery
 * @returns {Promise<Object>} Result object with success status
 */
export async function markPickedUp(deliveryId) {
    return updateDeliveryStatus(deliveryId, 'picked_up');
}

/**
 * Mark delivery as delivered
 * @param {string} deliveryId - ID of the delivery
 * @returns {Promise<Object>} Result object with success status
 */
export async function markDelivered(deliveryId) {
    return updateDeliveryStatus(deliveryId, 'delivered');
}

/**
 * Cancel delivery
 * @param {string} deliveryId - ID of the delivery
 * @returns {Promise<Object>} Result object with success status
 */
export async function cancelDelivery(deliveryId) {
    return updateDeliveryStatus(deliveryId, 'cancelled');
}

/**
 * Generate Google Maps directions link
 * @param {number} lat - Latitude
 * @param {number} lng - Longitude
 * @param {string} address - Address text
 * @returns {string} Google Maps directions URL
 */
export function generateDirectionsLink(lat, lng, address) {
    const destination = encodeURIComponent(address || `${lat},${lng}`);
    return `https://www.google.com/maps/dir/?api=1&destination=${destination}`;
}

/**
 * Get delivery status display text
 * @param {string} status - Delivery status
 * @returns {string} Formatted status text
 */
export function getDeliveryStatusText(status) {
    const statusMap = {
        'open': '🟢 Open',
        'assigned': '🟡 Assigned',
        'picked_up': '🟠 Picked Up',
        'delivered': '✅ Delivered',
        'cancelled': '❌ Cancelled'
    };
    
    return statusMap[status] || status;
}

/**
 * Get delivery status color for styling
 * @param {string} status - Delivery status
 * @returns {string} Tailwind CSS color class
 */
export function getDeliveryStatusColor(status) {
    const colorMap = {
        'open': 'text-green-600',
        'assigned': 'text-yellow-600',
        'picked_up': 'text-orange-600',
        'delivered': 'text-blue-600',
        'cancelled': 'text-red-600'
    };
    
    return colorMap[status] || 'text-gray-600';
}

/**
 * Check if delivery can be updated
 * @param {string} status - Current delivery status
 * @returns {Object} Object with available actions
 */
export function getAvailableActions(status) {
    const actions = {
        canPickUp: status === 'assigned',
        canDeliver: status === 'picked_up',
        canCancel: status === 'assigned' || status === 'picked_up'
    };
    
    return actions;
}

/**
 * Subscribe to delivery changes for realtime updates
 * @param {Function} callback - Function called when data changes
 * @returns {Function} Unsubscribe function
 */
export function subscribeToDeliveries(callback) {
    const supabase = getSupabase();
    
    const subscription = supabase
        .channel('deliveries_changes')
        .on(
            'postgres_changes',
            {
                event: '*',
                schema: 'public',
                table: 'deliveries'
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