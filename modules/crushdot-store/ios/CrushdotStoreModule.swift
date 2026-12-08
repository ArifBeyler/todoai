import ExpoModulesCore
import StoreKit
import UIKit

private let plans = [
  "com.arifbeyler.dayframe.pro.weekly": "weekly",
  "com.arifbeyler.dayframe.pro.yearly": "yearly"
]

// Keep honoring subscriptions purchased in earlier builds.
private func isProProduct(_ id: String) -> Bool {
  plans[id] != nil || id == "com.arifbeyler.dayframe.pro.monthly"
}

private func isWeeklyPeriod(_ period: Product.SubscriptionPeriod?) -> Bool {
  guard let period else { return false }
  return (period.unit == .week && period.value == 1) || (period.unit == .day && period.value == 7)
}

private func currentAccess() async -> [String] {
  for await result in Transaction.currentEntitlements {
    if case .verified(let transaction) = result,
       isProProduct(transaction.productID), !transaction.isUpgraded, transaction.revocationDate == nil {
      return ["pro"]
    }
  }
  return []
}

public final class CrushdotStoreModule: Module {
  private var updates: Task<Void, Never>?

  public func definition() -> ModuleDefinition {
    Name("CrushdotStore")

    OnCreate {
      self.updates = Task {
        for await result in Transaction.updates {
          guard case .verified(let transaction) = result, isProProduct(transaction.productID) else { continue }
          await transaction.finish()
          self.sendEvent("accessChanged", ["entitlements": await currentAccess()])
        }
      }
    }
    Events("accessChanged")
    OnDestroy { self.updates?.cancel() }

    AsyncFunction("products") { () async throws -> [[String: String]] in
      let products = try await Product.products(for: Array(plans.keys))
      let weekly = products.first { plans[$0.id] == "weekly" && isWeeklyPeriod($0.subscription?.subscriptionPeriod) }
      return products.compactMap { product in
        guard let plan = plans[product.id], product.type == .autoRenewable,
              let period = product.subscription?.subscriptionPeriod else { return nil }
        let unit: String
        if plan == "weekly", isWeeklyPeriod(period) {
          unit = "haftalık"
        } else if plan == "yearly", period.unit == .year, period.value == 1 {
          unit = "yıllık"
        } else {
          return nil
        }
        var details = ["id": product.id, "planId": plan, "title": product.displayName,
                "priceString": product.displayPrice, "periodLabel": unit]
        if plan == "yearly", period.unit == .year, let weekly,
           weekly.priceFormatStyle.currencyCode == product.priceFormatStyle.currencyCode,
           weekly.price > 0 {
          let annualized = weekly.price * 52
          let saving = NSDecimalNumber(decimal: (annualized - product.price) * 100 / annualized).doubleValue
          if saving >= 1 { details["savingLabel"] = "%\(Int(saving)) tasarruf" }
        }
        return details
      }
    }

    AsyncFunction("purchase") { (id: String) async throws -> [String: String] in
      guard plans[id] != nil, let product = try await Product.products(for: [id]).first,
            product.type == .autoRenewable else { return ["status": "failed"] }
      switch try await product.purchase() {
      case .success(.verified(let transaction)):
        await transaction.finish()
        return ["status": "purchased"]
      case .userCancelled: return ["status": "cancelled"]
      case .pending: return ["status": "pending"]
      default: return ["status": "failed"]
      }
    }

    AsyncFunction("restore") { () async throws -> [String] in
      try await AppStore.sync()
      return await currentAccess()
    }
    AsyncFunction("activeEntitlements") { () async -> [String] in await currentAccess() }
    AsyncFunction("manage") { @MainActor () async throws in
      guard let scene = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene })
        .first(where: { $0.activationState == .foregroundActive }) else {
        throw NSError(domain: "CrushdotStore", code: 1)
      }
      try await AppStore.showManageSubscriptions(in: scene)
    }
  }
}
