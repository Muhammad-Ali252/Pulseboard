using Pulseboard.Domain.Enums;

namespace Pulseboard.Domain;

public static class PlanPricing
{
    public static decimal MonthlyPrice(Plan plan) => plan switch
    {
        Plan.Starter => 19m,
        Plan.Pro => 49m,
        Plan.Business => 129m,
        Plan.Enterprise => 399m,
        _ => 0m,
    };
}
