"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Notification = void 0;
const model_1 = require("../persistence/model");
const mongoose_1 = require("mongoose");
const notificationSchema = new mongoose_1.Schema({
    userId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    title: {
        type: String,
        required: true,
        trim: true,
    },
    message: {
        type: String,
        required: true,
        trim: true,
    },
    isRead: {
        type: Boolean,
        default: false,
    },
    type: {
        type: String,
        enum: ['VERIFICATION_UPDATE', 'PLACEMENT_ALERT', 'ANNOUNCEMENT', 'DEADLINE'],
        default: 'ANNOUNCEMENT',
    },
}, {
    timestamps: true,
});
exports.Notification = (0, model_1.model)('Notification', notificationSchema);
exports.default = exports.Notification;
