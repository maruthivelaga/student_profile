"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const searchController_1 = require("../controllers/searchController");
const auth_1 = require("../middleware/auth");
const router = (0, express_1.Router)();
router.get('/', auth_1.protect, searchController_1.globalSearch);
router.get('/sections', auth_1.protect, searchController_1.getSearchSections);
exports.default = router;
