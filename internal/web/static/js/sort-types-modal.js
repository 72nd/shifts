import { Modal } from './modal.js';

export class SortTypesModal extends Modal {
    constructor(planToken, adminToken, onSuccess) {
        super('sort_types_modal');
        this.planToken = planToken;
        this.adminToken = adminToken;
        this.onSuccess = onSuccess;
        this.reset();
    }

    reset() {
        super.clearError();
        this.localTypes = []; // Local copy for managing changes within the modal
        this.originalTypes = []; // Backup of original order
        this.announcement = ''; // Screen reader text for the last keyboard move
    }

    openWith(types) {
        this.reset();
        // Make copies to manage local state
        this.localTypes = [...types];
        this.originalTypes = [...types];
        this.open();
    }

    handleSort(item, position) {
        let types = this.sortTypesModal.localTypes;

        // Get the type ID from the moved item
        const typeId = parseInt(item);
        if (!typeId) {
            console.warn('Invalid type ID:', item);
            return;
        }

        // Find the type object that was moved
        const type = types.find(t => t.id === typeId);
        if (!type) {
            console.warn('Type not found:', typeId);
            return;
        }

        // Create a new array with the updated order
        const newTypes = [...types];
        // First remove the item from its current position
        const currentIndex = newTypes.findIndex(t => t.id === typeId);
        const [removed] = newTypes.splice(currentIndex, 1);
        // Then insert it at the new position
        newTypes.splice(position, 0, removed);

        // Update our local types array with the new order
        this.sortTypesModal.localTypes = newTypes;
    }

    /**
     * Moves a type one place up (delta -1) or down (delta 1) for keyboard users.
     * Uses the same array as handleSort, so the saved order matches drag and drop.
     * @param {number} index - Current index of the type in localTypes
     * @param {number} delta - -1 to move up, 1 to move down
     * @param {string} title - Display title of the type, used for the announcement
     */
    moveType(index, delta, title) {
        const types = this.localTypes;
        const target = index + delta;
        if (target < 0 || target >= types.length) {
            return;
        }

        const newTypes = [...types];
        [newTypes[index], newTypes[target]] = [newTypes[target], newTypes[index]];
        this.localTypes = newTypes;

        this.announcement = AlpineI18n.t('a11y.move_type_result', {
            title: title,
            position: target + 1,
            total: types.length
        });

        // Rows are re-rendered after the move, so the pressed button is gone.
        // Focus the same control on the row's new position.
        const direction = delta < 0 ? 'up' : 'down';
        const otherDirection = delta < 0 ? 'down' : 'up';
        Alpine.nextTick(() => {
            const row = document.getElementById('sort_types_list')?.children[target];
            if (!row) {
                return;
            }
            let next = row.querySelector(`[data-move="${direction}"]`);
            if (!next || next.disabled) {
                next = row.querySelector(`[data-move="${otherDirection}"]`);
            }
            next?.focus();
        });
    }

    async submit() {
        const url = `/api/plans/${this.planToken}/types/order`;
        const options = {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'X-Admin-Token': this.adminToken
            },
            body: JSON.stringify({
                type_ids: this.localTypes.map(t => t.id)
            })
        };
        
        const errorMessage = AlpineI18n.t('shift_plans.view.error_updating_type_order');
        
        const { data } = await this.sendRequest(url, options, errorMessage);
        
        if (data !== null) {
            // Close modal and notify parent to update with new order
            this.close();
            if (this.onSuccess) {
                this.onSuccess(this.localTypes);
            }
            return true;
        }
        
        return false;
    }

    close() {
        // Restore original order if not saved
        this.localTypes = [...this.originalTypes];
        super.close();
    }
} 