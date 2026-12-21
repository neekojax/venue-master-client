export type AccountLeaseStatus = "全部租赁" | "部分租赁" | "部分租赁算力" | "非租赁" | "待撤场";

export type TransferRule = {
  id: number;
  source_pool_id: number;
  target_pool_id: number;
  source_name: string;
  target_name: string;
  transfer_ratio: number;
  start_time: string;
  end_time: string;
  remark?: string;
};

export type MiningPool = {
  transfer_master_id?: number;
  transfers?: TransferRule[];
  source_pool_id?: number;
  transfer_ratio?: number;
  start_time?: string;
  end_time?: string;
  id: number;
  venue_id: number;
  pool_name: string;
  pool_type: string;
  country: string;
  owner_type: number;
  heat_diss_mode: 0 | 1 | 2;
  // pool_category: string;
  is_overclocked?: number | null;
  overclock_hashrate_per_machine?: number | null;
  // energy_ratio: string;
  // basic_hosting_fee: string;
  master_link: string;
  backup_link?: string;
};

export type MiningPoolUpdate = {
  transfer?: Pick<TransferRule, "source_pool_id" | "transfer_ratio" | "start_time" | "end_time" | "remark">;
  transfers?: TransferRule[];
  id: number;
  venue_id: number;
  pool_name: string;
  pool_type: string;
  country: string;
  owner_type: number;
  status: number;
  pool_category: string;
  is_overclocked?: number | null;
  overclock_hashrate_per_machine?: number | null;
  // energy_ratio: string;
  // basic_hosting_fee: string;
  heat_diss_mode: number;
  link: string;
};

export type PoolRecordCreate = {
  venue_id: number;
  pool_id: number;
  start_time: string;
  end_time: string;
  theoretical_hashrate: number;
  hosted_machine: number;
  is_cloud_power?: number;
  leased_power?: number;
  is_overclocked?: number;
  overclock_hashrate_per_machine?: number;
};

export type PoolRecordUpdate = {
  id: number;
  venue_id: number;
  pool_id: number;
  start_time: string;
  end_time: string;
  theoretical_hashrate: number;
  hosted_machine: number;
  is_cloud_power?: number;
  leased_power?: number;
  is_overclocked?: number;
  overclock_hashrate_per_machine?: number;
};

export type AssetPoolRecord = {
  id: number;
  venue_id: number;
  pool_id: number;
  start_time: string;
  end_time: string;
  theoretical_hashrate: number;
  hosted_machine: number;
  is_overclocked?: number;
  overclock_hashrate_per_machine?: number;
  leased_power?: number;
  is_cloud_power?: number;
  asset_record_id?: number;
  source_updated_at?: string;
  base_record_id?: number;
  source_type?: number;
};

export type AssetPoolRecordCreate = {
  venue_id: number;
  pool_id: number;
  start_time: string;
  end_time: string;
  theoretical_hashrate: number;
  hosted_machine: number;
  is_overclocked?: number;
  overclock_hashrate_per_machine?: number;
  leased_power?: number;
  is_cloud_power?: number;
  asset_record_id?: number;
  source_updated_at?: string;
  base_record_id?: number;
  source_type?: number;
};

export type AssetPoolRecordUpdate = AssetPoolRecordCreate & {
  id: number;
};

export type AssetPoolRecordRebuild = {
  venue_id: number;
  pool_id: number;
};

export type HostRecordCreate = {
  venue_id: number; // 场馆ID
  pool_id: number; // 矿池ID
  start_time: string; // 开始时间
  end_time: string; // 结束时间
  hosting_price: number; // 托管单价
  hosting_expiry_date: string; // 托管到期日
  maintenance_price: number; // 运维单价
  power_consumption: number; // 功耗
  is_in_consignment: boolean; // 是否在寄售期
};

export type AssetSiteInfo = {
  id: number;
  name: string;
  group_id: string;
  status: string;
  venue_id: number;
  pool_id: number;
  asset_switch_enabled?: number;
  asset_switch_at?: string;
  created_at: string;
  updated_at: string;
};

export type AssetSiteMappingUpdate = {
  id: number;
  venue_id?: number;
  pool_id?: number;
  asset_switch_enabled?: number;
  asset_switch_at?: string;
};

export type HostRecordUpdate = {
  id: number; // ID
  venue_id: number; // 场馆ID
  pool_id: number; // 矿池ID
  start_time: string; // 开始时间
  end_time: string; // 结束时间
  hosting_price: number; // 托管单价
  hosting_expiry_date: string; // 托管到期日
  maintenance_price: number; // 运维单价
  power_consumption: number; // 功耗
  is_in_consignment: boolean; // 是否在寄售期
};
