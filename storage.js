/**
 * Storage helper for FoodShare app
 * Handles image compression and upload to Supabase storage
 */

import { getSupabase } from './supabase.js';

/**
 * Compress image client-side using canvas
 * @param {File} file - Image file to compress
 * @param {number} maxWidth - Maximum width (default: 1280)
 * @param {number} maxHeight - Maximum height (default: 1280)
 * @param {number} quality - JPEG quality 0-1 (default: 0.8)
 * @returns {Promise<Blob>} Compressed image blob
 */
export async function compressImage(file, maxWidth = 1280, maxHeight = 1280, quality = 0.8) {
    return new Promise((resolve, reject) => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const img = new Image();
        
        img.onload = () => {
            // Calculate new dimensions maintaining aspect ratio
            let { width, height } = img;
            
            if (width > maxWidth) {
                height = (height * maxWidth) / width;
                width = maxWidth;
            }
            
            if (height > maxHeight) {
                width = (width * maxHeight) / height;
                height = maxHeight;
            }
            
            // Set canvas dimensions
            canvas.width = width;
            canvas.height = height;
            
            // Draw and compress image
            ctx.drawImage(img, 0, 0, width, height);
            
            // Convert to blob with quality setting
            canvas.toBlob(
                (blob) => {
                    if (blob) {
                        resolve(blob);
                    } else {
                        reject(new Error('Failed to compress image'));
                    }
                },
                'image/jpeg',
                quality
            );
        };
        
        img.onerror = () => reject(new Error('Failed to load image'));
        img.src = URL.createObjectURL(file);
    });
}

/**
 * Generate unique filename for upload
 * @param {string} originalName - Original filename
 * @returns {string} Unique filename
 */
function generateUniqueFilename(originalName) {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 15);
    const extension = originalName.split('.').pop();
    return `listing_${timestamp}_${random}.${extension}`;
}

/**
 * Upload image to Supabase storage
 * @param {File|Blob} imageFile - Image file to upload
 * @param {string} originalName - Original filename for extension
 * @returns {Promise<string>} Public URL of uploaded image
 */
export async function uploadImage(imageFile, originalName) {
    try {
        const supabase = getSupabase();
        
        // Generate unique filename
        const filename = generateUniqueFilename(originalName);
        const filePath = `listing-photos/${filename}`;
        
        // Upload to Supabase storage
        const { data, error } = await supabase.storage
            .from('listing-photos')
            .upload(filePath, imageFile, {
                cacheControl: '3600',
                upsert: false
            });
        
        if (error) {
            throw error;
        }
        
        // Get public URL
        const { data: { publicUrl } } = supabase.storage
            .from('listing-photos')
            .getPublicUrl(filePath);
        
        return publicUrl;
        
    } catch (error) {
        console.error('Error uploading image:', error);
        throw new Error(`Failed to upload image: ${error.message}`);
    }
}

/**
 * Process and upload image with compression
 * @param {File} file - Image file to process
 * @returns {Promise<string>} Public URL of uploaded image
 */
export async function processAndUploadImage(file) {
    try {
        // Validate file type
        if (!file.type.startsWith('image/')) {
            throw new Error('File must be an image');
        }
        
        // Validate file size (max 10MB before compression)
        const maxSize = 10 * 1024 * 1024; // 10MB
        if (file.size > maxSize) {
            throw new Error('Image file too large (max 10MB)');
        }
        
        // Compress image
        const compressedBlob = await compressImage(file);
        
        // Check if compression helped with size
        if (compressedBlob.size > 400 * 1024) { // 400KB
            console.warn('Image still large after compression:', compressedBlob.size);
        }
        
        // Upload compressed image
        const publicUrl = await uploadImage(compressedBlob, file.name);
        
        return publicUrl;
        
    } catch (error) {
        console.error('Error processing image:', error);
        throw error;
    }
}

/**
 * Delete image from Supabase storage
 * @param {string} imageUrl - Public URL of image to delete
 * @returns {Promise<boolean>} Success status
 */
export async function deleteImage(imageUrl) {
    try {
        const supabase = getSupabase();
        
        // Extract file path from URL
        const urlParts = imageUrl.split('/');
        const filename = urlParts[urlParts.length - 1];
        const filePath = `listing-photos/${filename}`;
        
        // Delete from storage
        const { error } = await supabase.storage
            .from('listing-photos')
            .remove([filePath]);
        
        if (error) {
            throw error;
        }
        
        return true;
        
    } catch (error) {
        console.error('Error deleting image:', error);
        return false;
    }
}

/**
 * Get file size in human readable format
 * @param {number} bytes - File size in bytes
 * @returns {string} Human readable file size
 */
export function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/**
 * Validate image file
 * @param {File} file - File to validate
 * @returns {Object} Validation result with isValid and message
 */
export function validateImageFile(file) {
    // Check file type
    if (!file.type.startsWith('image/')) {
        return {
            isValid: false,
            message: 'Please select an image file'
        };
    }
    
    // Check file size (max 10MB)
    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
        return {
            isValid: false,
            message: `Image file too large. Maximum size is ${formatFileSize(maxSize)}`
        };
    }
    
    // Check dimensions (optional - can be done after loading)
    return {
        isValid: true,
        message: 'Image file is valid'
    };
} 