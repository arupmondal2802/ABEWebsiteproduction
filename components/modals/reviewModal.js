
import * as state from '../../state.js';
import * as api from '../../api.js';
import { handleNavigation } from '../../router.js';
import { showNotification } from '../../lib/utils.js';
import { setButtonLoadingState } from '../../dom-helpers.js';

export const openReviewModal = (serviceId) => {
    state.setCurrentReviewServiceId(serviceId);
    
    const modal = document.getElementById('review-modal');
    if (!modal) return;
    
    const form = document.getElementById('review-form');
    form.reset();
    document.getElementById('review-rating-value').value = '0';
    modal.querySelectorAll('.interactive-star-rating button i').forEach(star => star.className = 'far fa-star');

    const service = state.services.find(s => s.id === serviceId);
    document.getElementById('review-modal-title').textContent = `Review: ${service ? service.title : 'Service'}`;
    
    modal.classList.remove('hidden');
    modal.focus();

    const starContainer = modal.querySelector('#review-star-rating-input');
    const stars = starContainer.querySelectorAll('button');
    const ratingInput = document.getElementById('review-rating-value');

    const setRating = (rating) => {
        ratingInput.value = rating;
        stars.forEach(starBtn => {
            const starIcon = starBtn.querySelector('i');
            const currentRating = parseInt(starBtn.dataset.rating, 10);
            starIcon.className = currentRating <= rating ? 'fas fa-star' : 'far fa-star';
        });
    };

    const starClickHandler = e => {
        const starButton = e.target.closest('button');
        if (starButton && starButton.dataset.rating) {
            setRating(parseInt(starButton.dataset.rating, 10));
        }
    };
    
    // Remove old listener and add new one to prevent accumulation
    const newStarContainer = starContainer.cloneNode(true);
    starContainer.parentNode.replaceChild(newStarContainer, starContainer);
    newStarContainer.addEventListener('click', starClickHandler);
    
    form.onsubmit = async (e) => {
        e.preventDefault();
        const button = e.target.querySelector('button[type="submit"]');
        setButtonLoadingState(button, true);

        const review = {
            serviceId: state.currentReviewServiceId,
            rating: parseInt(ratingInput.value, 10),
            comment: document.getElementById('review-comment-input').value,
        };

        if (review.rating === 0) {
            showNotification('Please select a star rating.', 'error');
            setButtonLoadingState(button, false);
            return;
        }

        const success = await api.saveReview(review);
        if (success) {
            showNotification('Thank you for your review!', 'success');
            modal.classList.add('hidden');
            // Optimistically add review to local state
            if (state.userDetails) {
                const newReview = {
                    ...review,
                    reviewId: Date.now().toString(),
                    userId: state.userDetails.mobile,
                    userName: `${state.userDetails.firstName} ${state.userDetails.lastName}`.trim(),
                    timestamp: new Date().toISOString()
                };
                state.setReviews([...state.reviews, newReview]);
            }
            
            handleNavigation(); // Re-render current page with new review data
        } else {
             showNotification('Failed to submit review. Please try again.', 'error');
        }
        
        setButtonLoadingState(button, false);
    };
};
