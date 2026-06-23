"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.connectDB = void 0;
const mongoose_1 = __importDefault(require("mongoose"));
const dns_1 = __importDefault(require("dns"));
const connectDB = async () => {
    try {
        const connString = process.env.MONGO_URI || 'mongodb://localhost:27017/vfstr_aeps';
        if (connString.startsWith('mongodb+srv://')) {
            console.log('🌐 MongoDB SRV URL detected: Overriding DNS servers with public DNS (8.8.8.8, 1.1.1.1) to avoid queryTxt lookup timeouts...');
            dns_1.default.setServers(['8.8.8.8', '1.1.1.1']);
        }
        await mongoose_1.default.connect(connString);
        console.log(`📡 MongoDB Connected successfully.`);
    }
    catch (error) {
        console.error(`❌ MongoDB Connection Error: ${error.message}`);
        process.exit(1);
    }
};
exports.connectDB = connectDB;
exports.default = exports.connectDB;
